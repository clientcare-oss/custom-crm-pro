import React from "react";
import {
  Users,
  FileText,
  Search,
  Layers,
  Sparkles,
  Mic,
  Video,
  Compass,
  FolderKanban,
  Wand2,
  PenTool,
  ShieldCheck,
  Target,
  Puzzle,
  LineChart,
} from "lucide-react";

export interface InstrumentDefinition {
  id: string;
  sku: string;
  drawerTitle: string;
  drawerSubtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  categoryOverline: string;
  stageTitle: string;
  stageSubtitle: string;
  inspectorSubtitle?: string;
  valueHeadline?: string;
  valueSubheadline?: string;
  questionsCarousel?: string[];
  previewTranscript?: Array<{
    speaker: string;
    time: string;
    text: string;
    isUser?: boolean;
  }>;
  includedLabel: string;
  previewCardTitle: string;
  previewLines: Array<{
    speaker: string;
    text: string;
  }>;
  placardHeader: string;
  placardQuote: string;
  ctaLabel: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  capabilities: [string, string, string];
  howItWorksSteps: Array<{
    title: string;
    detail: string;
  }>;
  taskCategory: "meeting" | "document" | "concern";
  onOpen: () => void;
}

export function buildAllInstruments({
  contactId,
  setLocation,
  onOpenIepComparisonModal,
  onOpenRecorderModal,
  includeAdvocateOnly = true,
}: {
  contactId?: number;
  setLocation: (path: string) => void;
  onOpenIepComparisonModal: () => void;
  onOpenRecorderModal: () => void;
  includeAdvocateOnly?: boolean;
}): InstrumentDefinition[] {
  const advocateOnlyInstruments: InstrumentDefinition[] = includeAdvocateOnly
    ? [
        {
          id: "records-review-engine",
          sku: "PG-056 · ADVOCATE ONLY",
          drawerTitle: "Records Review Engine",
          drawerSubtitle: "10-screen student records review with team handoff.",
          icon: Search,
          categoryOverline: "ADVOCATE WORKSPACE · RECORDS REVIEW",
          stageTitle: "Records Review Engine",
          stageSubtitle:
            "Advocate-only student-specific 10-screen workflow where any advocate can pick up and finish.",
          inspectorSubtitle: "Resumable multi-advocate records review",
          valueHeadline: "Pick up any student's review right where the team left off.",
          valueSubheadline:
            "Every screen (PG-056-S01 through PG-056-S10) saves per-student state automatically.",
          includedLabel: "Advocate Side Only",
          previewCardTitle: "Handoff & Resume",
          previewLines: [
            {
              speaker: "Student Link:",
              text: "Each student case tracks its own 10-screen progress inside Student More Hub (PG-030-MORE).",
            },
            {
              speaker: "Task Launch:",
              text: "Starting a records review task takes you straight into that student's session.",
            },
          ],
          placardHeader: "WORKFLOW HANDOFF",
          placardQuote:
            "Return anytime to resume your screen, or let another advocate finish seamlessly.",
          ctaLabel: "Open Records Review Engine",
          capabilities: [
            "Student-specific resume",
            "10 numbered sub-pages",
            "Multi-advocate handoff",
          ],
          howItWorksSteps: [
            {
              title: "1. Open from a Student or Task",
              detail:
                "Launch from Student Workspace → More Hub or any Records Review task.",
            },
            {
              title: "2. Step through Screens 1–10",
              detail:
                "Progress and advocate attribution save continuously across PG-056-S01 through PG-056-S10.",
            },
          ],
          taskCategory: "document",
          onOpen: () =>
            setLocation(
              contactId
                ? `/students/${contactId}/records-review`
                : "/tools/records-review-engine"
            ),
        },
        {
          id: "media-library",
          sku: "PG-010-MED · COMPANY ASSETS",
          drawerTitle: "Media Library",
          drawerSubtitle: "Company covers, banners, and reusable files for emails & agreements.",
          icon: FolderKanban,
          categoryOverline: "TOOLS · COMPANY MEDIA LIBRARY",
          stageTitle: "Company Media Library",
          stageSubtitle:
            "Organize company-isolated covers, email graphics, and attachments across nested folders with stable links that never break on rename or move.",
          inspectorSubtitle: "Shared company gallery (Student Vault excluded)",
          valueHeadline: "One company gallery for every email, template, and agreement cover.",
          valueSubheadline:
            "Upload directly from any editor without losing your draft, and preview covers at their exact destination crop.",
          includedLabel: "Company Staff Only",
          previewCardTitle: "Stable Media References",
          previewLines: [
            {
              speaker: "Agreements:",
              text: "Set default contract template covers, override individual agreements, and toggle Parent Portal display.",
            },
            {
              speaker: "Emails:",
              text: "Insert images, attach files, and turn agreement covers into personalized per-family links.",
            },
          ],
          placardHeader: "COMPANY ISOLATION",
          placardQuote:
            "Student Document Vault records stay private and completely separate from your company Media Library.",
          ctaLabel: "Open Media Library",
          capabilities: [
            "Folders, subfolders & search",
            "Destination crop preview picker",
            "Rename & move-safe asset links",
          ],
          howItWorksSteps: [
            {
              title: "1. Upload & file company assets",
              detail:
                "Drop multiple covers, graphics, or PDFs into folders and subfolders inside PG-010-MED.",
            },
            {
              title: "2. Choose from Library anywhere",
              detail:
                "Insert images or attach files in emails and templates, or set contract covers with live crop previews.",
            },
          ],
          taskCategory: "document",
          onOpen: () => setLocation("/tools/media-library"),
        },
      ]
    : [];

  return [
    // 1. First Mate
    {
      id: "first-mate",
      sku: "PG-037 · LIVE AI COPILOT",
      drawerTitle: "First Mate",
      drawerSubtitle: "Know what to ask at your IEP meeting.",
      icon: Users,
      categoryOverline: "MEETING SUPPORT",
      stageTitle: "First Mate",
      stageSubtitle: "Stay present. Keep your next question close.",
      inspectorSubtitle: "Your IEP meeting companion",
      valueHeadline: "Walk into your next meeting prepared.",
      valueSubheadline: "Keep your questions, notes, and next steps together.",
      questionsCarousel: [
        "What baseline data supports this present level?",
        "Which research-based intervention will be used?",
        "How will the team measure progress?",
        "How often will we receive raw progress monitoring data?",
        "What happens if the benchmark is not met by quarter two?",
        "Will you include that commitment in the Prior Written Notice?",
      ],
      previewTranscript: [
        {
          speaker: "School team",
          time: "10:14 AM",
          text: "We're seeing progress in reading fluency this quarter.",
        },
        {
          speaker: "You",
          time: "10:16 AM",
          text: "Can you share how progress will be measured going forward?",
          isUser: true,
        },
        {
          speaker: "School team",
          time: "10:17 AM",
          text: "We'll use weekly reading data and report it at each progress update.",
        },
      ],
      includedLabel: "Included with Tools Access",
      previewCardTitle: "Meeting transcript",
      previewLines: [
        {
          speaker: "Team:",
          text: "We're seeing progress in reading fluency this quarter.",
        },
        {
          speaker: "Parent:",
          text: "Can you share how progress will be measured going forward?",
        },
        {
          speaker: "Team:",
          text: "We'll use weekly reading data and report it at each progress update.",
        },
      ],
      placardHeader: "Question for the team",
      placardQuote: "How will the team measure progress?",
      ctaLabel: "Launch First Mate",
      secondaryActionLabel: "Open in separate window",
      onSecondaryAction: () => {
        window.open(
          "/first-mate/popout",
          "firstmate_popout",
          "width=440,height=720,menubar=no,toolbar=no"
        );
      },
      capabilities: ["Live guidance", "Saved meeting notes", "Follow-up questions"],
      howItWorksSteps: [
        {
          title: "1. Launch before or during your IEP meeting",
          detail:
            "First Mate listens to the conversation or lets you log key district statements in real time.",
        },
        {
          title: "2. Receive calm, immediate questions to ask",
          detail:
            "When vague claims arise, First Mate surfaces clear, data-backed follow-up prompts right on screen.",
        },
        {
          title: "3. Save structured meeting notes automatically",
          detail:
            "Every decision, action item, and unanswered question is preserved for your post-meeting review.",
        },
      ],
      taskCategory: "meeting",
      onOpen: () =>
        setLocation(
          contactId ? `/first-mate?contactId=${contactId}` : "/first-mate"
        ),
    },

    // 2. PWN Decoder
    {
      id: "pwn-decoder",
      sku: "PG-010-PWN · NOTICE ANALYZER",
      drawerTitle: "PWN Decoder",
      drawerSubtitle: "Understand the school's written decision.",
      icon: Search,
      categoryOverline: "DOCUMENT ANALYSIS",
      stageTitle: "PWN Decoder",
      stageSubtitle:
        "See what the district proposed, refused, and left unsaid.",
      inspectorSubtitle: "Prior Written Notice translator",
      valueHeadline: "Spot every proposal, refusal, and missing rationale.",
      valueSubheadline: "Check all 7 federal IDEA notice requirements in seconds.",
      questionsCarousel: [
        "Which evaluation data supported this refusal?",
        "What other options did the IEP team consider and reject?",
        "Can you issue a formal Prior Written Notice for that decision?",
      ],
      includedLabel: "Included with Tools Access",
      previewCardTitle: "Notice scan",
      previewLines: [
        {
          speaker: "Refused:",
          text: "District declined parent request for an independent reading evaluation.",
        },
        {
          speaker: "Gap:",
          text: "No objective evaluation data or baseline scores were cited in Section 4.",
        },
        {
          speaker: "Next step:",
          text: "Request the specific assessment data used to justify the refusal.",
        },
      ],
      placardHeader: "Question for the team",
      placardQuote: "Which evaluation data supported this refusal?",
      ctaLabel: "Launch PWN Decoder",
      capabilities: [
        "7 federal checks",
        "Missing rationale scan",
        "Response letter draft",
      ],
      howItWorksSteps: [
        {
          title: "1. Upload or paste your Prior Written Notice",
          detail:
            "PWN Decoder checks all 7 mandatory IDEA elements (§300.503) required for any proposal or refusal.",
        },
        {
          title: "2. Spot vague rationales and missing data",
          detail:
            "Instantly see where the school failed to cite concrete evaluation results or options considered.",
        },
        {
          title: "3. Draft a targeted parent response",
          detail:
            "Generate a calm, firm follow-up letter requesting clarification or invoking IEE rights.",
        },
      ],
      taskCategory: "document",
      onOpen: () =>
        setLocation(
          contactId
            ? `/tools/pwn-decoder?contactId=${contactId}`
            : "/tools/pwn-decoder"
        ),
    },

    ...advocateOnlyInstruments,

    // 3. Parent Concerns (Worksheet Studio)
    {
      id: "worksheet-builder",
      sku: "PG-010-WS · PRACTICE STUDIO",
      drawerTitle: "Parent Concerns",
      drawerSubtitle: "Turn your priorities into a clear statement.",
      icon: Sparkles,
      categoryOverline: "MEETING PREPARATION",
      stageTitle: "Parent Concerns",
      stageSubtitle:
        "Turn everyday observations into a clear written parent input statement for the IEP.",
      inspectorSubtitle: "Guided parent input & prep studio",
      valueHeadline: "Make sure your voice is part of the official IEP record.",
      valueSubheadline: "Organize strengths, concerns, and requests before the meeting.",
      questionsCarousel: [
        "Will you attach our written parent concerns statement verbatim to the IEP?",
        "How does the draft address the reading fatigue we see at home?",
        "What accommodations can support multi-step directions in class?",
      ],
      includedLabel: "Included with Tools Access",
      previewCardTitle: "Parent concerns draft",
      previewLines: [
        {
          speaker: "Strength:",
          text: "Creative problem solver who thrives with visual schedules and hands-on tasks.",
        },
        {
          speaker: "Concern:",
          text: "Homework takes 2+ hours nightly due to multi-step decoding fatigue.",
        },
        {
          speaker: "Request:",
          text: "Attach this written parent input statement to the official IEP record.",
        },
      ],
      placardHeader: "Question for the team",
      placardQuote: "What is your top priority for the team to address today?",
      ctaLabel: "Launch Parent Concerns",
      capabilities: [
        "Guided concern builder",
        "Official IEP input format",
        "Printable PDF export",
      ],
      howItWorksSteps: [
        {
          title: "1. Choose an intake or parent concerns template",
          detail:
            "Select from Parent Concerns Agenda, Vision Statement, or Accommodation Checklist.",
        },
        {
          title: "2. Customize sections with guided prompts",
          detail:
            "Turn home observations into clear, actionable items for the IEP team.",
        },
        {
          title: "3. Export a clean printable PDF",
          detail:
            "Share with the IEP team ahead of time so parent input is recorded verbatim.",
        },
      ],
      taskCategory: "concern",
      onOpen: () =>
        setLocation(
          contactId
            ? `/tools/worksheet-builder?contactId=${contactId}`
            : "/tools/worksheet-builder"
        ),
    },

    // 4. State Complaint Builder
    {
      id: "state-complaint-builder",
      sku: "PG-020 · COMPLIANCE ENGINE",
      drawerTitle: "State Complaint Builder",
      drawerSubtitle: "Organize concerns into a structured draft.",
      icon: FileText,
      categoryOverline: "CONCERN & DISPUTE RESOLUTION",
      stageTitle: "State Complaint Builder",
      stageSubtitle:
        "Turn timeline facts and IDEA violations into a clear filing.",
      inspectorSubtitle: "Structured IDEA compliance & filing studio",
      valueHeadline: "Organize timeline facts and IDEA violations clearly.",
      valueSubheadline: "Link exhibits, dates, and proposed compensatory remedies.",
      includedLabel: "Included with Tools Access",
      previewCardTitle: "Drafting workspace",
      previewLines: [
        {
          speaker: "Issue:",
          text: "Speech-language therapy minutes were missed for 6 consecutive weeks.",
        },
        {
          speaker: "Evidence:",
          text: "IEP Section VII service log vs. district quarterly therapy attendance report.",
        },
        {
          speaker: "Remedy:",
          text: "Request 18 hours of compensatory speech-language instruction.",
        },
      ],
      placardHeader: "Question for the team",
      placardQuote: "What compensatory services will make your child whole?",
      ctaLabel: "Launch State Complaint Builder",
      capabilities: [
        "Violation mapping",
        "Evidence exhibits",
        "Proposed remedies",
      ],
      howItWorksSteps: [
        {
          title: "1. Select the procedural or substantive violation",
          detail:
            "Choose from IDEA violation categories such as missed services, evaluation delays, or PWN omissions.",
        },
        {
          title: "2. Attach dates and documentary exhibits",
          detail:
            "Link IEP pages, emails, and service logs directly to each factual statement.",
        },
        {
          title: "3. Generate a state-ready formal draft",
          detail:
            "Export a structured complaint complete with legal citations and proposed compensatory remedies.",
        },
      ],
      taskCategory: "concern",
      onOpen: () =>
        setLocation(
          contactId
            ? `/tools/state-complaint-builder?contactId=${contactId}`
            : "/tools/state-complaint-builder"
        ),
    },

    // 5. IEP Comparator
    {
      id: "iep-review",
      sku: "PG-010-IEP · DIFF ENGINE",
      drawerTitle: "IEP Comparator",
      drawerSubtitle: "See what changed before you agree.",
      icon: Layers,
      categoryOverline: "DOCUMENT COMPARISON & REVIEW",
      stageTitle: "IEP Comparator",
      stageSubtitle:
        "Compare drafts side-by-side to uncover service changes and gaps.",
      inspectorSubtitle: "Side-by-side IEP diff & gap checker",
      valueHeadline: "See every added, changed, or reduced service before signing.",
      valueSubheadline: "Compare current and proposed IEPs line by line.",
      questionsCarousel: [
        "Why were direct therapy minutes reduced in this draft?",
        "Present Levels note decoding needs—where is the corresponding annual goal?",
        "Can we keep current accommodations in place while we review new data?",
      ],
      includedLabel: "Included with Tools Access",
      previewCardTitle: "Draft comparison",
      previewLines: [
        {
          speaker: "Baseline:",
          text: "Present Levels note decoding needs, but no decoding goal is included.",
        },
        {
          speaker: "Change:",
          text: "Occupational therapy changed from 60 min/week to 30 min/week (-50%).",
        },
        {
          speaker: "Focus:",
          text: "Ask the team to align service minutes with current evaluation baselines.",
        },
      ],
      placardHeader: "Question for the team",
      placardQuote: "Why were direct therapy minutes reduced in this draft?",
      ctaLabel: "Launch IEP Comparator",
      secondaryActionLabel: "Quick PDF Compare Modal",
      onSecondaryAction: onOpenIepComparisonModal,
      capabilities: [
        "Side-by-side redline",
        "Goal & baseline audit",
        "Meeting question list",
      ],
      howItWorksSteps: [
        {
          title: "1. Upload your previous and proposed IEP drafts",
          detail:
            "Compare two IEP versions side-by-side or inspect a single draft for alignment between Present Levels and Goals.",
        },
        {
          title: "2. Review highlighted additions and reductions",
          detail:
            "Every change to accommodations, service minutes, and placement is flagged clearly.",
        },
        {
          title: "3. Bring prioritized questions to the table",
          detail:
            "Export your findings straight into First Mate or Parent Concerns before the meeting.",
        },
      ],
      taskCategory: "document",
      onOpen: () =>
        setLocation(
          contactId
            ? `/tools/iep-comparator?contactId=${contactId}`
            : "/tools/iep-comparator"
        ),
    },

    // 6. Document Vault (Secure Smart Files & Vault)
    {
      id: "document-vault",
      sku: "PG-033 · SMART FILES SUITE",
      drawerTitle: "Document Vault",
      drawerSubtitle: "Keep your child's records together.",
      icon: FolderKanban,
      categoryOverline: "ENCRYPTED DOCUMENT REPOSITORY",
      stageTitle: "Document Vault",
      stageSubtitle:
        "Store, organize, assign, and collect e-signatures on IEP records and packets.",
      inspectorSubtitle: "Encrypted IEP & evaluation record repository",
      valueHeadline: "Keep every IEP, evaluation, and notice in one secure place.",
      valueSubheadline: "Organized chronologically and ready for your next meeting.",
      includedLabel: "Included with Tools Access",
      previewCardTitle: "Indexed vault records",
      previewLines: [
        {
          speaker: "IEP PDF:",
          text: "2026 Annual IEP Draft — OCR-indexed with 6 goals and service matrix.",
        },
        {
          speaker: "EVAL:",
          text: "Private Neuropsychological Evaluation — subtest percentiles extracted.",
        },
        {
          speaker: "SIGNED:",
          text: "Family Release & Intake Smart File Packet — completed and verified.",
        },
      ],
      placardHeader: "Organized record",
      placardQuote: "Every evaluation score and service log in one vault.",
      ctaLabel: "Launch Document Vault",
      capabilities: [
        "OCR-indexed IEP storage",
        "Interactive questionnaires",
        "E-signature collection",
      ],
      howItWorksSteps: [
        {
          title: "1. Upload IEPs, psychoeducational evaluations, and PWNs",
          detail:
            "Documents are OCR-indexed and organized chronologically by school year.",
        },
        {
          title: "2. Assign interactive Smart File questionnaires",
          detail:
            "Collect structured family intake answers and legally binding e-signatures.",
        },
        {
          title: "3. Link files directly to comparison and complaint tools",
          detail:
            "Pull any vault document straight into IEP Comparator or State Complaint Builder.",
        },
      ],
      taskCategory: "document",
      onOpen: () =>
        setLocation(
          contactId ? `/contacts/${contactId}?tab=files` : "/smart-files"
        ),
    },

    // 7. Voyage — Meeting Recorder
    {
      id: "voyage-recorder",
      sku: "PG-010-REC · LIVE AUDIO & SCREEN",
      drawerTitle: "Voyage — Meeting Recorder",
      drawerSubtitle: "Capture live audio & instant speaker transcription.",
      icon: Mic,
      categoryOverline: "MEETING CAPTURE",
      stageTitle: "Voyage — Meeting Recorder",
      stageSubtitle:
        "Capture live IEP audio and screen streams with instant speaker transcription.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Live audio capture",
      previewLines: [
        {
          speaker: "04:12",
          text: "Psychologist confirms full reading & cognitive battery will finish by Nov 18.",
        },
        {
          speaker: "11:45",
          text: "Case manager agrees to send weekly fluency progress charts every Friday.",
        },
        {
          speaker: "19:08",
          text: "Team schedules 30-day review meeting to check accommodation fidelity.",
        },
      ],
      placardHeader: "KEY COMMITMENT LOGGED",
      placardQuote: "Weekly progress charts promised every Friday.",
      ctaLabel: "Open Voyage Recorder",
      secondaryActionLabel: "Quick Screen Capture Modal",
      onSecondaryAction: onOpenRecorderModal,
      capabilities: [
        "Browser & mic capture",
        "Whisper AI transcription",
        "Student Voyage Log sync",
      ],
      howItWorksSteps: [
        {
          title: "1. Capture Zoom, Meet, Teams, or in-person audio",
          detail:
            "Select your active meeting tab or microphone with one click.",
        },
        {
          title: "2. Real-time Whisper AI speech-to-text stream",
          detail:
            "Watch speaker-labeled transcript lines appear live as the meeting unfolds.",
        },
        {
          title: "3. Pin key commitments to the Student Dossier",
          detail:
            "Automatically saves the recording and action items to the student's Voyage Log.",
        },
      ],
      taskCategory: "meeting",
      onOpen: () =>
        setLocation(
          contactId
            ? `/tools/voyage-recorder?contactId=${contactId}`
            : "/tools/voyage-recorder"
        ),
    },

    // 8. Meeting Analyzer
    {
      id: "meeting-analyzer",
      sku: "PG-044 · POST-MEETING AI",
      drawerTitle: "Meeting Analyzer",
      drawerSubtitle: "Search transcripts, commitments & takeaways.",
      icon: Video,
      categoryOverline: "POST-MEETING SYNTHESIS",
      stageTitle: "Meeting Analyzer",
      stageSubtitle:
        "Jump to exact timestamps, extract school commitments, and draft recap letters.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Post-meeting synthesis",
      previewLines: [
        {
          speaker: "14:31",
          text: "Commitment: District agreed to fund an Independent Educational Evaluation (IEE).",
        },
        {
          speaker: "28:04",
          text: "Refusal: Request for 1:1 paraprofessional aide during transitions was declined.",
        },
        {
          speaker: "Recap:",
          text: "48-hour parent follow-up summary letter generated and ready to send.",
        },
      ],
      placardHeader: "FOLLOW-UP PROMPT",
      placardQuote:
        "Confirm every verbal agreement in writing within 48 hours.",
      ctaLabel: "Open Meeting Analyzer",
      capabilities: [
        "Timestamp keyword search",
        "Commitment extraction",
        "48-hour recap letter",
      ],
      howItWorksSteps: [
        {
          title: "1. Review recorded IEP sessions with synced transcripts",
          detail:
            "Search any keyword across full meeting audio to jump straight to that moment.",
        },
        {
          title: "2. Extract school commitments and refused requests",
          detail:
            "Automatically separates agreed action items from items requiring a PWN.",
        },
        {
          title: "3. Generate a 48-hour parent follow-up email",
          detail:
            "Send a clear written summary to memorialize what was decided at the table.",
        },
      ],
      taskCategory: "meeting",
      onOpen: () =>
        setLocation(
          contactId
            ? `/post-meeting-review/${contactId}`
            : "/post-meeting-review"
        ),
    },

    // 9. Case Compass & Timeline
    {
      id: "timeline-builder",
      sku: "PG-025 · CASE COMPASS",
      drawerTitle: "Case Compass & Timeline",
      drawerSubtitle: "Track evaluation & IEP statutory deadlines.",
      icon: Compass,
      categoryOverline: "CASE CHRONOLOGY & STRATEGY",
      stageTitle: "Case Compass & Timeline",
      stageSubtitle:
        "Map evaluations, IEPs, PWNs, and statutory 60-day or 30-day compliance deadlines.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Chronological map",
      previewLines: [
        {
          speaker: "Oct 05:",
          text: "Parent signed consent for initial psychoeducational evaluation.",
        },
        {
          speaker: "Dec 04:",
          text: "Statutory 60-day evaluation completion deadline (14 days remaining).",
        },
        {
          speaker: "Export:",
          text: "Chronology linked to State Complaint and Mediation timeline packet.",
        },
      ],
      placardHeader: "NEXT STATUTORY DEADLINE",
      placardQuote: "Request evaluation copies 5 days before the meeting.",
      ctaLabel: "Open Case Compass",
      capabilities: [
        "Visual case chronology",
        "60-day & annual countdowns",
        "Mediation timeline export",
      ],
      howItWorksSteps: [
        {
          title: "1. Plot every evaluation, IEP, and PWN on one timeline",
          detail:
            "See your child's entire special education history in chronological order.",
        },
        {
          title: "2. Monitor 60-day and 30-day statutory countdowns",
          detail:
            "Automatic alerts flag overdue evaluations or missed annual review windows.",
        },
        {
          title: "3. Export chronological packets for dispute resolution",
          detail:
            "Generate a clean timeline exhibit for state complaints or mediation.",
        },
      ],
      taskCategory: "concern",
      onOpen: () =>
        setLocation(
          contactId ? `/case-compass?studentId=${contactId}` : "/case-compass"
        ),
    },

    // 10. Advocacy AI Strategy Engine
    {
      id: "advocacy-assistant",
      sku: "PG-013-AI · AI PROMPT VAULT",
      drawerTitle: "Advocacy AI Strategy Engine",
      drawerSubtitle: "Locked IEP prompts & SMART goals",
      icon: Wand2,
      categoryOverline: "AI STRATEGY & PROMPT VAULT",
      stageTitle: "Advocacy AI Strategy Engine",
      stageSubtitle:
        "Curated special education legal prompts, SMART goal writers, and rebuttal scripts.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Strategy generator",
      previewLines: [
        {
          speaker: "Goal AI:",
          text: "Generated measurable Orton-Gillingham decoding SMART goal with 85% mastery criteria.",
        },
        {
          speaker: "Matrix:",
          text: "Matched executive functioning deficits to 8 classroom testing accommodations.",
        },
        {
          speaker: "Rebuttal:",
          text: "Drafted parent response to ‘making adequate grade-level progress’ claim.",
        },
      ],
      placardHeader: "SMART GOAL FORMULA",
      placardQuote:
        "Is the goal specific, measurable, and tied to a baseline?",
      ctaLabel: "Open AI Strategy Engine",
      capabilities: [
        "SMART Goal Generator",
        "Accommodation Matrix",
        "Parent Rebuttal Drafter",
      ],
      howItWorksSteps: [
        {
          title: "1. Browse the Locked IEP & Section 504 Prompt Vault",
          detail:
            "Select proven advocacy prompts for goals, accommodations, IEE requests, and rebuttals.",
        },
        {
          title: "2. Generate measurable SMART goals in seconds",
          detail:
            "Turn vague draft goals into baseline-driven, quantifiable IEP objectives.",
        },
      ],
      taskCategory: "concern",
      onOpen: () => setLocation("/automations?tab=ai-vault"),
    },

    // 11. Letter Builder (Quick Micro-Tool)
    {
      id: "letter-builder",
      sku: "QUICK TOOL · CORRESPONDENCE",
      drawerTitle: "Letter Builder",
      drawerSubtitle: "Create custom advocacy letters",
      icon: PenTool,
      categoryOverline: "QUICK MICRO-TOOL · CORRESPONDENCE",
      stageTitle: "Letter Builder",
      stageSubtitle:
        "Draft formal IEE requests, 10-day notices, and evaluation consent letters.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Formal letter draft",
      previewLines: [
        {
          speaker: "Template:",
          text: "Request for Independent Educational Evaluation (IEE) at Public Expense.",
        },
        {
          speaker: "Citation:",
          text: "Pursuant to 34 C.F.R. § 300.502, I disagree with the district's evaluation.",
        },
        {
          speaker: "Action:",
          text: "Requesting written response and IEE criteria within 10 business days.",
        },
      ],
      placardHeader: "PAPER TRAIL RULE",
      placardQuote: "If it wasn't written down, it didn't happen.",
      ctaLabel: "Open Letter Builder",
      capabilities: [
        "IEE request letters",
        "Evaluation requests",
        "Post-meeting follow-ups",
      ],
      howItWorksSteps: [
        {
          title: "1. Choose a formal correspondence template",
          detail:
            "Select from IEE requests, initial evaluation referrals, or record requests.",
        },
        {
          title: "2. Customize with student dates and export",
          detail:
            "Send a clear, legally grounded letter that starts statutory timelines.",
        },
      ],
      taskCategory: "concern",
      onOpen: () =>
        setLocation(
          contactId
            ? `/state-complaint-builder?contactId=${contactId}`
            : "/state-complaint-builder"
        ),
    },

    // 12. PWN Checker (Quick Micro-Tool)
    {
      id: "pwn-checker",
      sku: "QUICK TOOL · COMPLIANCE CHECK",
      drawerTitle: "PWN Checker",
      drawerSubtitle: "Review for PWN indicators",
      icon: ShieldCheck,
      categoryOverline: "QUICK MICRO-TOOL · COMPLIANCE",
      stageTitle: "PWN Checker",
      stageSubtitle:
        "Quickly verify whether a school decision triggered a mandatory Prior Written Notice.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Trigger checklist",
      previewLines: [
        {
          speaker: "Trigger 1:",
          text: "Did the district propose or refuse to change identification or placement?",
        },
        {
          speaker: "Trigger 2:",
          text: "Did the district refuse a parent request for an evaluation or service?",
        },
        {
          speaker: "Result:",
          text: "Formal Prior Written Notice under 34 C.F.R. § 300.503 is required.",
        },
      ],
      placardHeader: "COMPLIANCE CHECK",
      placardQuote:
        "Did the school put their refusal in a formal Prior Written Notice?",
      ctaLabel: "Open PWN Checker",
      capabilities: [
        "§300.503 trigger check",
        "Refusal documentation",
        "Notice demand draft",
      ],
      howItWorksSteps: [
        {
          title: "1. Check if a verbal refusal requires a PWN",
          detail:
            "Any refusal relating to identification, evaluation, placement, or FAPE requires written notice.",
        },
      ],
      taskCategory: "document",
      onOpen: () =>
        setLocation(
          contactId
            ? `/tools/pwn-decoder?contactId=${contactId}`
            : "/tools/pwn-decoder"
        ),
    },

    // 13. Goal Bank (Quick Micro-Tool)
    {
      id: "goal-bank",
      sku: "QUICK TOOL · SMART GOALS",
      drawerTitle: "Goal Bank",
      drawerSubtitle: "Browse measurable goal examples",
      icon: Target,
      categoryOverline: "QUICK MICRO-TOOL · IEP GOALS",
      stageTitle: "Goal Bank",
      stageSubtitle:
        "Browse measurable, baseline-driven IEP goals across reading, math, speech, and executive function.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Sample SMART goals",
      previewLines: [
        {
          speaker: "Reading:",
          text: "Given a grade-level passage, student will decode multisyllabic words at 90% accuracy.",
        },
        {
          speaker: "Exec Fn:",
          text: "Using a visual checklist, student will initiate multi-step tasks within 2 minutes.",
        },
        {
          speaker: "Speech:",
          text: "Across 4 of 5 trials, student will formulate complex sentences during peer dialogue.",
        },
      ],
      placardHeader: "MEASURABLE TARGET",
      placardQuote: "Every goal needs a clear baseline and mastery criterion.",
      ctaLabel: "Browse Goal Bank",
      capabilities: [
        "Reading & dyslexia goals",
        "Executive function targets",
        "Speech & OT benchmarks",
      ],
      howItWorksSteps: [
        {
          title: "1. Filter goals by domain and grade level",
          detail:
            "Explore hundreds of IDEA-compliant SMART goals ready to adapt for your child's IEP.",
        },
      ],
      taskCategory: "meeting",
      onOpen: () => setLocation("/automations?tab=ai-vault"),
    },

    // 14. Accommodation Bank (Quick Micro-Tool)
    {
      id: "accommodation-bank",
      sku: "QUICK TOOL · SUPPORTS",
      drawerTitle: "Accommodation Bank",
      drawerSubtitle: "Find classroom & testing supports",
      icon: Puzzle,
      categoryOverline: "QUICK MICRO-TOOL · ACCOMMODATIONS",
      stageTitle: "Accommodation Bank",
      stageSubtitle:
        "Match your child's learning profile to concrete presentation, setting, and timing supports.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Support matrix",
      previewLines: [
        {
          speaker: "Timing:",
          text: "Extended time (1.5x–2x) on all timed assignments, quizzes, and state assessments.",
        },
        {
          speaker: "Setting:",
          text: "Small-group, reduced-distraction testing environment with noise-canceling headphones.",
        },
        {
          speaker: "Access:",
          text: "Teacher-provided guided notes and chunked multi-step instructions.",
        },
      ],
      placardHeader: "SUPPORT QUESTION",
      placardQuote:
        "Which accommodations remove barriers without lowering expectations?",
      ctaLabel: "Browse Accommodations",
      capabilities: [
        "Presentation supports",
        "Testing environments",
        "Sensory & ADHD tools",
      ],
      howItWorksSteps: [
        {
          title: "1. Search accommodations by area of need",
          detail:
            "Find specific wording for IEP Section IV and Section 504 accommodation plans.",
        },
      ],
      taskCategory: "meeting",
      onOpen: () => setLocation("/automations?tab=ai-vault"),
    },

    // 15. Progress Tracker (Quick Micro-Tool)
    {
      id: "progress-tracker",
      sku: "QUICK TOOL · DATA MONITORING",
      drawerTitle: "Progress Tracker",
      drawerSubtitle: "Track and visualize IEP progress",
      icon: LineChart,
      categoryOverline: "QUICK MICRO-TOOL · PROGRESS MONITORING",
      stageTitle: "Progress Tracker",
      stageSubtitle:
        "Track benchmark data across grading periods to spot stagnation early.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Progress trendline",
      previewLines: [
        {
          speaker: "Q1 Data:",
          text: "Reading fluency baseline: 62 words correct per minute (WCPM).",
        },
        {
          speaker: "Q2 Data:",
          text: "Current probe: 64 WCPM — flat trendline indicates need for intensive intervention.",
        },
        {
          speaker: "Action:",
          text: "Request an IEP review to adjust instructional methodology and frequency.",
        },
      ],
      placardHeader: "DATA QUESTION",
      placardQuote:
        "If the data shows flat progress for two quarters, what are we changing?",
      ctaLabel: "Open Progress Tracker",
      capabilities: [
        "Quarterly probe logging",
        "Regression detection",
        "IEP review triggers",
      ],
      howItWorksSteps: [
        {
          title: "1. Compare quarterly progress reports against annual targets",
          detail:
            "Spot when a student is not on track to master annual goals so you can request an early IEP review.",
        },
      ],
      taskCategory: "document",
      onOpen: () =>
        setLocation(
          contactId ? `/case-compass?studentId=${contactId}` : "/case-compass"
        ),
    },

    // 16. Waypoint Places
    {
      id: "waypoint-places",
      sku: "PG-010-PLC · RELOCATION INTELLIGENCE",
      drawerTitle: "Waypoint Places",
      drawerSubtitle: "Find a place where your family can thrive",
      icon: Compass,
      categoryOverline: "FAMILY RELOCATION INTELLIGENCE",
      stageTitle: "Waypoint Places",
      stageSubtitle:
        "Explore Georgia communities, school districts, specialized programs, and personalized Family Fit Scores.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Georgia Relocation Map",
      previewLines: [
        {
          speaker: "Community:",
          text: "Forsyth County, GA — North Metro corridor with structured IEP teams and greenways.",
        },
        {
          speaker: "Priorities:",
          text: "Weight Academics, Specialized Programs, Safety, Lifestyle, Affordability, and Commute.",
        },
        {
          speaker: "Explorer:",
          text: "Interactive MapLibre GL JS + Cloudflare R2 PMTiles boundary & school district layers.",
        },
      ],
      placardHeader: "RELOCATION QUESTION",
      placardQuote:
        "Which school district and community best match our child's support needs?",
      ctaLabel: "Open Waypoint Places",
      capabilities: [
        "District & county boundaries",
        "Personalized Family Fit Score",
        "Side-by-side area compare",
      ],
      howItWorksSteps: [
        {
          title: "1. Select your family's top priorities in Find Your Fit",
          detail:
            "Choose Academics, Specialized Programs, Safety, Lifestyle, Affordability, or Commute to dynamically weight your Family Fit Score.",
        },
        {
          title: "2. Explore Georgia counties, school districts, and layers",
          detail:
            "Toggle School Districts, Community Scores, School Locations, Neighborhoods, and Parks on the interactive MapLibre canvas.",
        },
        {
          title: "3. Compare communities or publish public snapshots in Places Studio",
          detail:
            "Compare two Georgia communities side by side, or open Places Studio to curate data and publish offline-resilient public snapshots to Cloudflare R2.",
        },
      ],
      taskCategory: "concern",
      onOpen: () => setLocation("/tools/waypoint-places"),
    },

    // 17. The Studio
    {
      id: "the-studio",
      sku: "PG-049 · COLLABORATIVE TEACHING & TASK BOARD",
      drawerTitle: "The Studio",
      drawerSubtitle: "Collaborative board for notes, tasks, brainstorming, and live teaching",
      icon: Sparkles,
      categoryOverline: "COLLABORATIVE STUDIO & LIVE TEACHING",
      stageTitle: "The Studio",
      stageSubtitle:
        "Brainstorm on Neon or Whiteboard surfaces, convert sticky notes into synchronized CRM tasks, and present live multi-page lessons.",
      includedLabel: "Included in your plan",
      previewCardTitle: "Neon Teaching & Task Board",
      previewLines: [
        {
          speaker: "Surfaces:",
          text: "Switch seamlessly between Neon (#000820), Whiteboard, and 3-column Cards view.",
        },
        {
          speaker: "Tasks Sync:",
          text: "Convert any sticky note into a live CRM task or drag onto Teammates & My Focus.",
        },
        {
          speaker: "Present:",
          text: "Full-screen teaching mode with multi-page annotations and clean audience window.",
        },
      ],
      placardHeader: "TEAM COLLABORATION",
      placardQuote:
        "Support that unites the team: Listen → Plan → Act. One clear next step.",
      ctaLabel: "Open The Studio",
      capabilities: [
        "Neon, Whiteboard & Cards surfaces",
        "1:1 CRM Task & My Focus sync",
        "Full-screen live teaching mode",
      ],
      howItWorksSteps: [
        {
          title: "1. Sketch, brainstorm, and add sticky notes on Neon or Whiteboard",
          detail:
            "Use smooth freehand pen, highlighter, shapes, connectors, and sticky notes with controlled neon contrast.",
        },
        {
          title: "2. Convert notes into tasks and drag to assign",
          detail:
            "Turn any sticky note into a synchronized CRM task without duplicates, or drop onto a teammate or My Focus.",
        },
        {
          title: "3. Launch full-screen Presentation & Teaching Mode",
          detail:
            "Teach across multiple pages with live annotations, laser pointer, Go Full Screen, and an audience-safe window.",
        },
      ],
      taskCategory: "meeting",
      onOpen: () => setLocation("/studio"),
    },
  ];
}

