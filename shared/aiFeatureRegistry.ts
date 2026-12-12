/**
 * Centralized AI Feature Registry (`shared/aiFeatureRegistry.ts`)
 *
 * Single authoritative registry of every AI-capable feature in Custom CRM Pro.
 * - Every feature carries a stable internal `featureId`, CRM Page ID, module,
 *   supported processing routes, required capabilities, data categories,
 *   hardware requirements, cost profile, and miniature CRM impact preview.
 * - The 10 primary routing features power the Routing Room primary bank and
 *   the Company Policy Gauge (exact non-double-counted denominator = 10).
 * - Secondary/supporting features live in expandable categories and are also
 *   enforced by the centralized gateway — unknown or unregistered feature IDs
 *   fail closed.
 */

export type FeatureRouteMode = "on_device_only" | "cloud_only" | "either" | "off";

export type AiFeatureCategory =
  | "records_review"
  | "advocacy_tools"
  | "meeting_tools"
  | "communication"
  | "crofty"
  | "additional_processing";

export type AiCapabilityKind =
  | "inference"
  | "extraction"
  | "document_analysis"
  | "ocr"
  | "embeddings"
  | "stt"
  | "tts"
  | "classification";

export type DataCategoryKey =
  | "original_files"
  | "original_page_images"
  | "extracted_text"
  | "student_identifiers"
  | "review_findings"
  | "page_references"
  | "exact_quotes"
  | "generated_recommendations"
  | "embeddings"
  | "processing_metadata"
  | "audio_streams"
  | "meeting_transcripts";

export type DataSharingRule =
  | "keep_on_device"
  | "sync_to_crm"
  | "share_manually"
  | "allow_approved_provider"
  | "block";

export interface DataCategoryDefinition {
  key: DataCategoryKey;
  label: string;
  primary: boolean;
  containsProtectedInfo: boolean;
  allowedRules: DataSharingRule[];
  defaultLocalRule: DataSharingRule;
  defaultCloudRule: DataSharingRule;
}

export interface FeaturePreviewTemplate {
  previewTitle: string;
  /** Miniature UI archetype rendered on the right side of the Inspection Desk */
  previewKind:
    | "meeting_runner"
    | "transcript_card"
    | "iep_diff"
    | "pwn_checklist"
    | "concern_card"
    | "crofty_bubble"
    | "email_draft"
    | "worksheet_block"
    | "recap_summary"
    | "voice_player"
    | "generic_panel";
  headline: string;
  sourceMeta: string;
  rightBadgeLocal: string;
  rightBadgeCloud: string;
  rightBadgeEither: string;
  rightBadgeOff: string;
  impactLocal: string;
  impactCloud: string;
  impactEither: string;
  impactOff: string;
}

export interface AiFeatureDefinition {
  featureId: string;
  displayName: string;
  shortLabel: string;
  pageId: string;
  module: string;
  category: AiFeatureCategory;
  /** True for the 10 primary features shown in the main Routing Room bank & policy gauge denominator */
  primaryInRoutingBank: boolean;
  /** Parent primary feature ID when this entry is a sub-operation (prevents gauge double-counting) */
  parentFeatureId?: string;
  description: string;
  intendedPurpose: string;
  plainLanguageExplanation: string;
  supportedModes: FeatureRouteMode[];
  defaultMode: FeatureRouteMode;
  requiredCapabilities: AiCapabilityKind[];
  approvedProviders: string[];
  approvedModels: string[];
  dataCategories: DataCategoryKey[];
  possibleDestinations: string[];
  localHardwareRequirement: string;
  supportsBackgroundProcessing: boolean;
  audience: "staff" | "parent" | "both";
  requiredPermission: string;
  estimatedCostPerRunCents: number;
  estimatedMonthlyRuns: number;
  subOperations: string[];
  preview: FeaturePreviewTemplate;
}

export const DATA_CATEGORY_DEFINITIONS: Record<DataCategoryKey, DataCategoryDefinition> = {
  original_files: {
    key: "original_files",
    label: "Original files",
    primary: true,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "sync_to_crm", "share_manually", "allow_approved_provider", "block"],
    defaultLocalRule: "keep_on_device",
    defaultCloudRule: "allow_approved_provider",
  },
  extracted_text: {
    key: "extracted_text",
    label: "Extracted text",
    primary: true,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "sync_to_crm", "share_manually", "allow_approved_provider", "block"],
    defaultLocalRule: "keep_on_device",
    defaultCloudRule: "allow_approved_provider",
  },
  review_findings: {
    key: "review_findings",
    label: "Review findings",
    primary: true,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "sync_to_crm", "share_manually", "block"],
    defaultLocalRule: "sync_to_crm",
    defaultCloudRule: "sync_to_crm",
  },
  page_references: {
    key: "page_references",
    label: "Page references",
    primary: true,
    containsProtectedInfo: false,
    allowedRules: ["keep_on_device", "sync_to_crm", "share_manually", "allow_approved_provider"],
    defaultLocalRule: "sync_to_crm",
    defaultCloudRule: "sync_to_crm",
  },
  exact_quotes: {
    key: "exact_quotes",
    label: "Exact quotes",
    primary: true,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "share_manually", "sync_to_crm", "block"],
    defaultLocalRule: "share_manually",
    defaultCloudRule: "share_manually",
  },
  original_page_images: {
    key: "original_page_images",
    label: "Original page images",
    primary: false,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "sync_to_crm", "allow_approved_provider", "block"],
    defaultLocalRule: "keep_on_device",
    defaultCloudRule: "allow_approved_provider",
  },
  student_identifiers: {
    key: "student_identifiers",
    label: "Student identifiers",
    primary: false,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "block", "allow_approved_provider"],
    defaultLocalRule: "keep_on_device",
    defaultCloudRule: "block",
  },
  generated_recommendations: {
    key: "generated_recommendations",
    label: "Generated recommendations",
    primary: false,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "sync_to_crm", "share_manually", "block"],
    defaultLocalRule: "sync_to_crm",
    defaultCloudRule: "sync_to_crm",
  },
  embeddings: {
    key: "embeddings",
    label: "Embeddings",
    primary: false,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "allow_approved_provider", "block"],
    defaultLocalRule: "keep_on_device",
    defaultCloudRule: "allow_approved_provider",
  },
  processing_metadata: {
    key: "processing_metadata",
    label: "Processing metadata",
    primary: false,
    containsProtectedInfo: false,
    allowedRules: ["keep_on_device", "sync_to_crm", "block"],
    defaultLocalRule: "sync_to_crm",
    defaultCloudRule: "sync_to_crm",
  },
  audio_streams: {
    key: "audio_streams",
    label: "Meeting audio",
    primary: true,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "allow_approved_provider", "block"],
    defaultLocalRule: "keep_on_device",
    defaultCloudRule: "allow_approved_provider",
  },
  meeting_transcripts: {
    key: "meeting_transcripts",
    label: "Transcripts",
    primary: true,
    containsProtectedInfo: true,
    allowedRules: ["keep_on_device", "sync_to_crm", "share_manually", "block"],
    defaultLocalRule: "keep_on_device",
    defaultCloudRule: "sync_to_crm",
  },
};

export const DATA_SHARING_RULE_LABELS: Record<DataSharingRule, string> = {
  keep_on_device: "Keep on device",
  sync_to_crm: "Sync to CRM",
  share_manually: "Manual sharing only",
  allow_approved_provider: "Allow approved provider",
  block: "Block",
};

export const FEATURE_ROUTE_LABELS: Record<FeatureRouteMode, string> = {
  on_device_only: "On-device only",
  cloud_only: "Cloud only",
  either: "Either",
  off: "Off",
};

export const FEATURE_CATEGORY_LABELS: Record<AiFeatureCategory, string> = {
  records_review: "Records Review",
  advocacy_tools: "Advocacy Tools",
  meeting_tools: "Meeting Tools",
  communication: "Communication",
  crofty: "Crofty Assistant",
  additional_processing: "Additional Processing",
};

/**
 * Authoritative CRM AI Feature Registry.
 * First 10 entries are the exact primary Routing Room bank (default baseline matches
 * the reference: 5 On-device only, 2 Cloud only, 1 Either, 2 Off = 80% AI enabled).
 */
export const AI_FEATURE_REGISTRY: readonly AiFeatureDefinition[] = [
  // ── 10 PRIMARY ROUTING BANK FEATURES ─────────────────────────────────────────
  {
    featureId: "records_review",
    displayName: "Records Review",
    shortLabel: "Records Review",
    pageId: "PG-056",
    module: "Records Review Engine (Stations 01–09)",
    category: "records_review",
    primaryInRoutingBank: true,
    description:
      "End-to-end nine-station Records Review pipeline: document classification, OCR, extraction, evaluation observatory, IEP inspection, alignment circuit, findings, QA verification, Blueprint package preparation, and unattended background execution.",
    intendedPurpose: "Prepare structured, cited IEP & evaluation reviews for advocate human verification.",
    plainLanguageExplanation:
      "Reads student IEPs, evaluations, and progress reports to flag gaps and draft Blueprint discussion questions.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["ocr", "extraction", "document_analysis", "inference", "embeddings"],
    approvedProviders: ["ollama", "lm_studio", "local_server", "cloudflare_workers_ai", "openai", "anthropic", "google_gemini", "azure_openai"],
    approvedModels: ["llama3.1:8b", "qwen2.5:14b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "gpt-4o-mini"],
    dataCategories: [
      "original_files",
      "extracted_text",
      "review_findings",
      "page_references",
      "exact_quotes",
      "original_page_images",
      "student_identifiers",
      "generated_recommendations",
      "embeddings",
      "processing_metadata",
    ],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI", "Company CRM (Reviewed Outputs)"],
    localHardwareRequirement: "16 GB+ RAM (Apple Silicon / CUDA GPU recommended for fast 70B or OCR vision)",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "records_review.run",
    estimatedCostPerRunCents: 18,
    estimatedMonthlyRuns: 45,
    subOperations: [
      "Records Intake & Classification (S01)",
      "OCR & Scanned PDF Text Extraction",
      "Student Intelligence Extraction (S02)",
      "Evaluation Observatory Analysis (S04)",
      "IEP Inspection & SMART Goal Audit (S05)",
      "Alignment Circuit Mapping (S06)",
      "Findings Dispatch & Blueprint Prep (S07–S09)",
      "Unattended Background Automation",
    ],
    preview: {
      previewTitle: "Meeting Runner preview",
      previewKind: "meeting_runner",
      headline: "Ask how reading progress will be measured.",
      sourceMeta: "Source · IEP page 8",
      rightBadgeLocal: "No passage shared",
      rightBadgeCloud: "Approved cloud excerpt",
      rightBadgeEither: "Local preferred · Guarded",
      rightBadgeOff: "AI suggestions disabled",
      impactLocal:
        "The meeting question and page reference will appear in Meeting Runner. Exact student document wording will remain on this device unless an authorized person shares it.",
      impactCloud:
        "Approved cloud AI prepares the meeting question and findings under company data rules. Advocate human verification in Station 08 is still required before family sharing.",
      impactEither:
        "Processing runs on the company local processor first. Cloud AI is only used if authorized fallback rules permit it.",
      impactOff:
        "Automated Records Review AI preparation is turned off. Advocates can still complete all nine stations manually using CRM records.",
    },
  },
  {
    featureId: "meeting_transcription",
    displayName: "Meeting transcription",
    shortLabel: "Meeting transcription",
    pageId: "PG-037",
    module: "First Mate & Voyage Meeting Audio",
    category: "meeting_tools",
    primaryInRoutingBank: true,
    description:
      "Live and uploaded speech-to-text transcription for IEP meetings, Blueprint calls, and voice notes.",
    intendedPurpose: "Convert spoken meeting turns into searchable text for advocate review.",
    plainLanguageExplanation:
      "Turns spoken words during IEP or Blueprint meetings into written notes for the advocate.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["stt"],
    approvedProviders: ["local_whisper", "ollama", "cloudflare_workers_ai", "openai", "assemblyai", "deepgram"],
    approvedModels: ["whisper-large-v3-local", "@cf/openai/whisper", "whisper-1", "assemblyai-universal-v3"],
    dataCategories: ["audio_streams", "meeting_transcripts", "student_identifiers", "processing_metadata"],
    possibleDestinations: ["Local Whisper Engine", "Approved Cloud STT", "Company CRM Notes"],
    localHardwareRequirement: "8 GB+ RAM (Whisper small/medium local CPU or GPU)",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "first_mate.use",
    estimatedCostPerRunCents: 24,
    estimatedMonthlyRuns: 30,
    subOperations: ["First Mate Live Audio Turns", "Voice Field Dictation", "Recorded Meeting Audio Ingestion"],
    preview: {
      previewTitle: "Live Transcript preview",
      previewKind: "transcript_card",
      headline: "“Team agreed to add weekly decoding progress probes.”",
      sourceMeta: "Turn 14 · 18:42 · Local Whisper",
      rightBadgeLocal: "Audio stays on device",
      rightBadgeCloud: "Cloud STT stream",
      rightBadgeEither: "Local STT preferred",
      rightBadgeOff: "Transcription off",
      impactLocal:
        "Meeting audio is transcribed exclusively on your registered local machine. Raw audio never leaves the local network.",
      impactCloud:
        "Audio chunks stream only to company-approved speech providers (Whisper/AssemblyAI). Live transcripts save into advocate-only notes.",
      impactEither:
        "Uses local Whisper when online; pauses or asks before switching to approved cloud STT.",
      impactOff:
        "Automatic speech-to-text is disabled. Advocates can still type manual meeting notes in Meeting Space.",
    },
  },
  {
    featureId: "iep_comparison",
    displayName: "IEP comparison",
    shortLabel: "IEP comparison",
    pageId: "PG-010-IEP",
    module: "IEP Comparator & Post-Meeting Review",
    category: "advocacy_tools",
    primaryInRoutingBank: true,
    description:
      "Cross-version comparison of historical, draft, and issued IEPs across goals, service minutes, placement, accommodations, and FBA/BIP supports.",
    intendedPurpose: "Spot silent service cuts, weakened goals, and missing accommodations across IEP versions.",
    plainLanguageExplanation:
      "Compares an older IEP against a new draft or issued IEP to highlight what changed or went missing.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["document_analysis", "extraction", "inference"],
    approvedProviders: ["ollama", "lm_studio", "local_server", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "gpt-4o-mini"],
    dataCategories: [
      "original_files",
      "extracted_text",
      "review_findings",
      "page_references",
      "exact_quotes",
      "student_identifiers",
    ],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI", "Company CRM"],
    localHardwareRequirement: "16 GB+ RAM recommended for side-by-side multi-IEP context",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "tools.iep_comparator",
    estimatedCostPerRunCents: 12,
    estimatedMonthlyRuns: 25,
    subOperations: ["Historical IEP Diff", "Goal & Baseline Audit", "Service Minutes & Placement Diff", "Post-Meeting Issued IEP Check"],
    preview: {
      previewTitle: "IEP Comparator preview",
      previewKind: "iep_diff",
      headline: "Speech therapy changed from 60 min/wk to 30 min/wk.",
      sourceMeta: "2025 IEP p. 11 → 2026 Draft p. 12",
      rightBadgeLocal: "PDFs stay on device",
      rightBadgeCloud: "Approved cloud diff",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "AI diff off",
      impactLocal:
        "Both IEP PDFs are compared locally. Only verified change flags and page numbers sync to the CRM workspace.",
      impactCloud:
        "Approved cloud models compare IEP sections under company data restrictions; raw quotes stay restricted per rule.",
      impactEither:
        "Runs on-device when available; obeys your company fallback setting if the local device is offline.",
      impactOff:
        "AI comparison is disabled; advocates can still open both PDFs side by side manually.",
    },
  },
  {
    featureId: "pwn_review",
    displayName: "PWN review",
    shortLabel: "PWN review",
    pageId: "PG-010-PWN",
    module: "PWN Decoder & Compliance Auditor",
    category: "advocacy_tools",
    primaryInRoutingBank: true,
    description:
      "Audits Prior Written Notices against 34 C.F.R. §300.503(b)(1)–(7) elements, flags missing rationales, and drafts follow-up questions.",
    intendedPurpose: "Identify procedural notice omissions quickly for advocate review.",
    plainLanguageExplanation:
      "Checks a school’s Prior Written Notice letter to see whether required explanations were left out.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["document_analysis", "inference"],
    approvedProviders: ["ollama", "lm_studio", "local_server", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "gpt-4o-mini"],
    dataCategories: [
      "original_files",
      "extracted_text",
      "review_findings",
      "page_references",
      "exact_quotes",
      "generated_recommendations",
    ],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI", "Company CRM"],
    localHardwareRequirement: "8 GB+ RAM local inference",
    supportsBackgroundProcessing: false,
    audience: "staff",
    requiredPermission: "tools.pwn_decoder",
    estimatedCostPerRunCents: 6,
    estimatedMonthlyRuns: 20,
    subOperations: ["34 C.F.R. §300.503 Element Audit", "Refusal Rationale Gap Detection", "PWN Follow-Up Question Drafting"],
    preview: {
      previewTitle: "PWN Decoder preview",
      previewKind: "pwn_checklist",
      headline: "Missing evaluation data used to refuse 1:1 reading support.",
      sourceMeta: "34 C.F.R. §300.503(b)(3) · Notice p. 2",
      rightBadgeLocal: "Notice kept local",
      rightBadgeCloud: "Approved cloud audit",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "PWN AI off",
      impactLocal:
        "The Prior Written Notice text stays on the local device; only structured checklist flags sync to the advocate’s review.",
      impactCloud:
        "Notice text is analyzed by the company-approved cloud model; advocate triage still controls final findings.",
      impactEither:
        "Analyzes locally when connected and follows your configured fallback rule otherwise.",
      impactOff:
        "Automated PWN checks are turned off; advocates can still score the 7 federal elements manually.",
    },
  },
  {
    featureId: "concern_extraction",
    displayName: "Concern extraction",
    shortLabel: "Concern extraction",
    pageId: "PG-056-S03",
    module: "Living Parent Concerns Registry",
    category: "advocacy_tools",
    primaryInRoutingBank: true,
    description:
      "Extracts and clusters parent concerns from intake, discovery calls, notes, emails, and transcripts while preserving exact parent wording.",
    intendedPurpose: "Ensure every family concern stays traceable to its original words and school records.",
    plainLanguageExplanation:
      "Gathers what parents shared across calls and emails into one organized concerns list without rewriting their words.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["extraction", "inference"],
    approvedProviders: ["ollama", "lm_studio", "local_server", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.1-8b-instruct", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"],
    dataCategories: [
      "extracted_text",
      "review_findings",
      "exact_quotes",
      "student_identifiers",
      "generated_recommendations",
    ],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI", "Company CRM"],
    localHardwareRequirement: "8 GB+ RAM local inference",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "records_review.run",
    estimatedCostPerRunCents: 4,
    estimatedMonthlyRuns: 40,
    subOperations: ["Discovery & Email Concern Extraction", "Duplicate Concern Detection", "Question Bank Matching", "Parent Concerns Statement Draft"],
    preview: {
      previewTitle: "Parent Concerns preview",
      previewKind: "concern_card",
      headline: "“He finishes his work, but I sit beside him the whole time.”",
      sourceMeta: "PC-01 · Discovery Call · Prompting unknown",
      rightBadgeLocal: "Local extraction only",
      rightBadgeCloud: "Approved cloud assist",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "Manual entry only",
      impactLocal:
        "Parent notes and emails are scanned locally. Original parent wording stays verbatim and Crofty’s framing stays editable.",
      impactCloud:
        "Approved cloud models assist with grouping concerns and drafting candidate questions under company restrictions.",
      impactEither:
        "Runs locally first, honoring your company fallback setting when offline.",
      impactOff:
        "Automatic concern extraction is off; advocates add and link parent concerns manually in Station 03.",
    },
  },
  {
    featureId: "crofty_general_help",
    displayName: "Crofty general help",
    shortLabel: "Crofty general help",
    pageId: "PG-001",
    module: "Crofty the Compass (CRM & Portal)",
    category: "crofty",
    primaryInRoutingBank: true,
    description:
      "Conversational CRM guidance, contextual page help, Knowledge Base retrieval, and permitted Parent Portal guidance via Crofty.",
    intendedPurpose: "Answer workflow questions and guide staff and families step-by-step.",
    plainLanguageExplanation:
      "Powers Crofty’s chat answers, workflow tips, and Knowledge Base lookups across the CRM.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "cloud_only",
    requiredCapabilities: ["inference", "embeddings"],
    approvedProviders: ["cloudflare_workers_ai", "openai", "anthropic", "google_gemini", "ollama", "lm_studio"],
    approvedModels: ["@cf/meta/llama-3.1-8b-instruct", "gpt-4o-mini", "llama3.1:8b"],
    dataCategories: ["processing_metadata", "student_identifiers", "generated_recommendations"],
    possibleDestinations: ["Approved Cloud AI", "Company Local Processor"],
    localHardwareRequirement: "8 GB+ RAM for local conversational model",
    supportsBackgroundProcessing: false,
    audience: "both",
    requiredPermission: "crofty.use",
    estimatedCostPerRunCents: 1,
    estimatedMonthlyRuns: 300,
    subOperations: ["General CRM Chat", "Contextual Page Guidance", "Parent Portal Help", "Knowledge Base Q&A", "Memory & Retrieval"],
    preview: {
      previewTitle: "Crofty Assistant preview",
      previewKind: "crofty_bubble",
      headline: "“Upload the latest IEP first, then we’ll inspect Station 05.”",
      sourceMeta: "Crofty · Contextual guidance · No student PDF attached",
      rightBadgeLocal: "Local Crofty model",
      rightBadgeCloud: "Cloud workflow help",
      rightBadgeEither: "Hybrid Crofty",
      rightBadgeOff: "Crofty chat off",
      impactLocal:
        "Crofty runs against your local model server with zero external traffic. Deterministic checklists still work even if offline.",
      impactCloud:
        "Crofty answers general CRM and workflow questions via your approved cloud provider without sending raw student documents.",
      impactEither:
        "Uses your preferred destination and never attaches restricted student files when cloud is used.",
      impactOff:
        "AI chat in Crofty is disabled; deterministic page checklists and Page ID tools continue operating normally.",
    },
  },
  {
    featureId: "general_email_drafts",
    displayName: "General email drafts",
    shortLabel: "General email drafts",
    pageId: "PG-045",
    module: "Communications, Templates & Messages",
    category: "communication",
    primaryInRoutingBank: true,
    description:
      "Drafts, polishes, shortens, and summarizes parent emails, school correspondence, and message templates.",
    intendedPurpose: "Speed up clear, professional advocacy communication without auto-sending.",
    plainLanguageExplanation:
      "Helps advocates polish or summarize email and message drafts before a human clicks send.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "cloud_only",
    requiredCapabilities: ["inference"],
    approvedProviders: ["cloudflare_workers_ai", "openai", "anthropic", "google_gemini", "ollama", "lm_studio"],
    approvedModels: ["@cf/meta/llama-3.1-8b-instruct", "gpt-4o-mini", "llama3.1:8b"],
    dataCategories: ["extracted_text", "student_identifiers", "generated_recommendations"],
    possibleDestinations: ["Approved Cloud AI", "Company Local Processor"],
    localHardwareRequirement: "8 GB+ RAM local inference",
    supportsBackgroundProcessing: false,
    audience: "staff",
    requiredPermission: "communications.draft",
    estimatedCostPerRunCents: 1,
    estimatedMonthlyRuns: 180,
    subOperations: ["Email Drafting & Tone Rewrite", "Email Thread Summarization", "SMS Reply Assistance", "Parent & School Correspondence"],
    preview: {
      previewTitle: "Email Composer preview",
      previewKind: "email_draft",
      headline: "“Thank you for sharing the draft IEP. Please send reading probe data before Thursday.”",
      sourceMeta: "Forms Press Draft · Human review required before send",
      rightBadgeLocal: "Drafted on device",
      rightBadgeCloud: "Approved cloud draft",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "AI drafting off",
      impactLocal:
        "Draft rewrites run locally on your device. No email text is transmitted to external AI providers.",
      impactCloud:
        "Approved cloud AI assists with wording and clarity; advocates review and edit every draft before sending.",
      impactEither:
        "Uses your configured preference while blocking unapproved student identifiers.",
      impactOff:
        "AI email rewriting is disabled; all email templates and manual sending work normally.",
    },
  },
  {
    featureId: "worksheet_drafting",
    displayName: "Worksheet drafting",
    shortLabel: "Worksheet drafting",
    pageId: "PG-010-WS",
    module: "Worksheet Studio & Templates",
    category: "communication",
    primaryInRoutingBank: true,
    description:
      "Generates and refines discovery worksheets, parent preparation guides, and structured advocacy checklists.",
    intendedPurpose: "Help staff build clear, reusable family prep worksheets faster.",
    plainLanguageExplanation:
      "Helps rewrite or organize parent prep worksheets and reusable templates.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "either",
    requiredCapabilities: ["inference"],
    approvedProviders: ["ollama", "lm_studio", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.1-8b-instruct", "gpt-4o-mini"],
    dataCategories: ["generated_recommendations", "processing_metadata"],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI"],
    localHardwareRequirement: "8 GB+ RAM local inference",
    supportsBackgroundProcessing: false,
    audience: "staff",
    requiredPermission: "templates.edit",
    estimatedCostPerRunCents: 1,
    estimatedMonthlyRuns: 60,
    subOperations: ["Discovery Worksheet Rewrite", "Parent Checklist Structuring", "Template Copy Refinement"],
    preview: {
      previewTitle: "Worksheet Studio preview",
      previewKind: "worksheet_block",
      headline: "Section 2 · What helps your child get started on homework?",
      sourceMeta: "Master Worksheet · Generic template text (no student PII)",
      rightBadgeLocal: "Local rewrite",
      rightBadgeCloud: "Cloud rewrite",
      rightBadgeEither: "Local first · Cloud allowed",
      rightBadgeOff: "Manual editing only",
      impactLocal:
        "Worksheet rewrites stay on your local machine with zero cloud calls.",
      impactCloud:
        "Approved cloud AI polishes reusable worksheet prompts (no student records attached).",
      impactEither:
        "Prefers your local processor when online and respects your fallback rule for non-sensitive templates.",
      impactOff:
        "AI text assist is turned off; Worksheet Studio editing and printing remain fully available.",
    },
  },
  {
    featureId: "meeting_recap",
    displayName: "Meeting recap",
    shortLabel: "Meeting recap",
    pageId: "PG-043-MTG",
    module: "Meeting Runner, First Mate & Case Compass",
    category: "meeting_tools",
    primaryInRoutingBank: true,
    description:
      "Synthesizes meeting transcripts and notes into advocate recaps, Case Compass drafts, Who Has the Ball updates, and follow-up recommendations.",
    intendedPurpose: "Turn live IEP meetings into clear, verified post-meeting action plans.",
    plainLanguageExplanation:
      "Summarizes what happened in a meeting and drafts next steps for the advocate to review.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "off",
    requiredCapabilities: ["inference", "document_analysis"],
    approvedProviders: ["ollama", "lm_studio", "local_server", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "gpt-4o-mini"],
    dataCategories: [
      "meeting_transcripts",
      "review_findings",
      "generated_recommendations",
      "student_identifiers",
    ],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI", "Case Compass Pending Draft"],
    localHardwareRequirement: "16 GB+ RAM for full-meeting transcript synthesis",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "meeting_workspace.manage",
    estimatedCostPerRunCents: 10,
    estimatedMonthlyRuns: 30,
    subOperations: ["Live Meeting Fast/Deep Suggestions", "Post-Meeting Summary Draft", "Case Compass & Who Has the Ball Draft", "Follow-Up Action Recommendations"],
    preview: {
      previewTitle: "Meeting Recap preview",
      previewKind: "recap_summary",
      headline: "Pending Case Compass draft: School to send PWN by Friday.",
      sourceMeta: "Draft only · Requires advocate approval",
      rightBadgeLocal: "Local synthesis",
      rightBadgeCloud: "Approved cloud recap",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "Feature disabled",
      impactLocal:
        "Transcripts are summarized locally into an internal draft; nothing publishes to parents until approved.",
      impactCloud:
        "Approved cloud AI drafts the internal recap and pending Case Compass update for advocate sign-off.",
      impactEither:
        "Summarizes locally first and follows company fallback policy if the local device is unavailable.",
      impactOff:
        "AI meeting recap is disabled. Advocates log meeting decisions and Case Compass updates manually.",
    },
  },
  {
    featureId: "voice_narration",
    displayName: "Voice narration",
    shortLabel: "Voice narration",
    pageId: "PG-042",
    module: "Crofty Voice & Parent Portal Audio",
    category: "crofty",
    primaryInRoutingBank: true,
    description:
      "Generates natural spoken audio for Crofty guidance prompts across the CRM and Parent Portal, tracked in PG-042 Voice Metrics.",
    intendedPurpose: "Make guided workflow prompts listenable for staff and parents.",
    plainLanguageExplanation:
      "Reads Crofty’s short workflow tips out loud using neural voice narration.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "off",
    requiredCapabilities: ["tts"],
    approvedProviders: ["local_piper_tts", "elevenlabs", "openai", "cloudflare_workers_ai"],
    approvedModels: ["piper-local-en", "eleven_turbo_v2_5", "gpt-4o-mini-tts", "@cf/deepgram/aura-1"],
    dataCategories: ["processing_metadata"],
    possibleDestinations: ["Local TTS Engine", "Approved Cloud Voice Provider"],
    localHardwareRequirement: "4 GB+ RAM (Piper local neural TTS)",
    supportsBackgroundProcessing: false,
    audience: "both",
    requiredPermission: "crofty.voice",
    estimatedCostPerRunCents: 2,
    estimatedMonthlyRuns: 120,
    subOperations: ["Advocate Guided Audio Prompts", "Parent Portal Audio Prompts", "Saved Clip Replay"],
    preview: {
      previewTitle: "Voice Narration preview",
      previewKind: "voice_player",
      headline: "“Upload the latest IEP first, then click Run Full Review.”",
      sourceMeta: "Crofty Audio · Cached clip · Zero student PII spoken",
      rightBadgeLocal: "Local TTS only",
      rightBadgeCloud: "Cloud neural voice",
      rightBadgeEither: "Local TTS preferred",
      rightBadgeOff: "Voice narration off",
      impactLocal:
        "Spoken guidance runs on local TTS or browser voice only; no audio prompts are sent to cloud voice providers.",
      impactCloud:
        "Approved cloud voice synthesizes short non-PII Crofty prompts and caches clips to minimize credit cost.",
      impactEither:
        "Prefers local TTS first and respects your voice budget and fallback rules.",
      impactOff:
        "Neural voice narration is off. All written text guidance in Crofty continues working normally.",
    },
  },

  // ── EXPANDABLE SECONDARY / SUPPORTING CRM AI FEATURES ────────────────────────
  {
    featureId: "state_complaint_ai",
    displayName: "State Complaint drafting & issue refinement",
    shortLabel: "State Complaint AI",
    pageId: "PG-020",
    module: "State Complaint Builder",
    category: "advocacy_tools",
    primaryInRoutingBank: false,
    parentFeatureId: "records_review",
    description: "Refines statutory allegations, factual chronologies, and binder narratives in State Complaint Builder.",
    intendedPurpose: "Assist advocates organizing factual allegations and citations.",
    plainLanguageExplanation: "Helps structure complaint narratives and check IDEA regulatory prongs.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["inference", "document_analysis"],
    approvedProviders: ["ollama", "lm_studio", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"],
    dataCategories: ["extracted_text", "review_findings", "exact_quotes", "student_identifiers"],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI"],
    localHardwareRequirement: "16 GB+ RAM recommended",
    supportsBackgroundProcessing: false,
    audience: "staff",
    requiredPermission: "state_complaint.edit",
    estimatedCostPerRunCents: 9,
    estimatedMonthlyRuns: 10,
    subOperations: ["3-Prong Statutory Issue Refinement", "Chronological Narrative Assist", "Binder Purpose Framing"],
    preview: {
      previewTitle: "State Complaint preview",
      previewKind: "generic_panel",
      headline: "Draft allegation mapped to IDEA evaluation timeline requirements.",
      sourceMeta: "PG-020 · Advocate verification required",
      rightBadgeLocal: "Local drafting only",
      rightBadgeCloud: "Approved cloud assist",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "Manual drafting only",
      impactLocal: "All allegation facts and student details remain on the local processor.",
      impactCloud: "Approved cloud provider assists with narrative drafting under company policy.",
      impactEither: "Runs locally first, honoring configured fallback rules.",
      impactOff: "AI complaint writing helpers are turned off; manual complaint builder works normally.",
    },
  },
  {
    featureId: "fba_bip_analysis",
    displayName: "FBA / BIP & behavioral support analysis",
    shortLabel: "FBA / BIP analysis",
    pageId: "PG-056-S04",
    module: "Evaluation Observatory & Behavior Review",
    category: "advocacy_tools",
    primaryInRoutingBank: false,
    parentFeatureId: "records_review",
    description: "Reviews Functional Behavioral Assessments and Behavior Intervention Plans for function alignment and positive supports.",
    intendedPurpose: "Identify missing antecedents, replacement behaviors, or data tracking in BIPs.",
    plainLanguageExplanation: "Checks behavior evaluations and plans to verify proactive supports are included.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["document_analysis", "extraction"],
    approvedProviders: ["ollama", "lm_studio", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"],
    dataCategories: ["original_files", "extracted_text", "review_findings", "student_identifiers"],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI"],
    localHardwareRequirement: "16 GB+ RAM recommended",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "records_review.run",
    estimatedCostPerRunCents: 8,
    estimatedMonthlyRuns: 12,
    subOperations: ["FBA Function Extraction", "BIP Positive Support Alignment", "Crisis/Safety Plan Review"],
    preview: {
      previewTitle: "Behavior Review preview",
      previewKind: "generic_panel",
      headline: "BIP lacks replacement behavior mastery criteria.",
      sourceMeta: "Source · FBA/BIP page 4",
      rightBadgeLocal: "Records stay local",
      rightBadgeCloud: "Approved cloud review",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "AI behavior review off",
      impactLocal: "Sensitive behavioral records never leave local hardware.",
      impactCloud: "Analyzed by company-approved cloud provider under active data rules.",
      impactEither: "Runs locally first; follows fallback policy if offline.",
      impactOff: "AI FBA/BIP analysis disabled; manual review remains available.",
    },
  },
  {
    featureId: "case_compass_ai",
    displayName: "Case Compass & Who Has the Ball synthesis",
    shortLabel: "Case Compass AI",
    pageId: "PG-025",
    module: "Case Compass & Timeline",
    category: "advocacy_tools",
    primaryInRoutingBank: false,
    parentFeatureId: "meeting_recap",
    description: "Drafts pending Case Compass updates, timeline summaries, and Who Has the Ball status from notes and calls.",
    intendedPurpose: "Keep case status current as pending drafts awaiting human approval.",
    plainLanguageExplanation: "Prepares pending case status drafts so advocates spend less time summarizing.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["inference"],
    approvedProviders: ["ollama", "lm_studio", "cloudflare_workers_ai", "openai"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"],
    dataCategories: ["review_findings", "generated_recommendations", "processing_metadata"],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI", "Pending Draft Queue"],
    localHardwareRequirement: "8 GB+ RAM",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "case_compass.edit",
    estimatedCostPerRunCents: 3,
    estimatedMonthlyRuns: 45,
    subOperations: ["Case Compass Pending Draft", "Who Has the Ball Suggestion", "Timeline Q&A (Ask Case History)"],
    preview: {
      previewTitle: "Case Compass preview",
      previewKind: "generic_panel",
      headline: "Draft status: Awaiting school evaluation consent response.",
      sourceMeta: "Pending human approval before parent visibility",
      rightBadgeLocal: "Local draft",
      rightBadgeCloud: "Approved cloud draft",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "Manual updates only",
      impactLocal: "Drafts are generated locally and held in the pending approval queue.",
      impactCloud: "Approved cloud provider prepares pending draft updates; never auto-published.",
      impactEither: "Local preferred with policy-enforced fallback.",
      impactOff: "AI Case Compass drafting disabled; manual Case Compass edits remain active.",
    },
  },
  {
    featureId: "embeddings_vector_search",
    displayName: "Embeddings & semantic document search",
    shortLabel: "Embeddings & search",
    pageId: "PG-056",
    module: "Document Intelligence & Knowledge Base",
    category: "additional_processing",
    primaryInRoutingBank: false,
    parentFeatureId: "records_review",
    description: "Computes vector embeddings for semantic retrieval across student documents and Knowledge Base provisions.",
    intendedPurpose: "Locate relevant passages and statutes quickly during reviews and meetings.",
    plainLanguageExplanation: "Creates mathematical search indexes so the CRM can find matching passages fast.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["embeddings"],
    approvedProviders: ["ollama", "lm_studio", "cloudflare_workers_ai", "openai"],
    approvedModels: ["nomic-embed-text", "@cf/baai/bge-base-en-v1.5", "text-embedding-3-small"],
    dataCategories: ["embeddings", "extracted_text", "processing_metadata"],
    possibleDestinations: ["Company Local Processor", "Approved Cloud Embeddings"],
    localHardwareRequirement: "4 GB+ RAM (nomic-embed-text local)",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "records_review.run",
    estimatedCostPerRunCents: 1,
    estimatedMonthlyRuns: 200,
    subOperations: ["Document Chunk Embeddings", "Knowledge Base Vector Retrieval"],
    preview: {
      previewTitle: "Semantic Search preview",
      previewKind: "generic_panel",
      headline: "Matched 3 passages discussing extended time accommodations.",
      sourceMeta: "Vector index · Page citations preserved",
      rightBadgeLocal: "Local embeddings",
      rightBadgeCloud: "Cloud embeddings",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "Keyword search only",
      impactLocal: "Document embeddings are computed locally without sending text to cloud embedding APIs.",
      impactCloud: "Uses approved cloud embedding provider under company data rules.",
      impactEither: "Computes embeddings locally when worker is online.",
      impactOff: "Semantic vector search is off; exact keyword search remains fully operational.",
    },
  },
  {
    featureId: "document_ocr_classification",
    displayName: "Vault OCR & automatic file classification",
    shortLabel: "OCR & classification",
    pageId: "PG-023-SCAN",
    module: "Document Vault & Mobile Camera Scanner",
    category: "additional_processing",
    primaryInRoutingBank: false,
    parentFeatureId: "records_review",
    description: "Performs Vision OCR on scanned PDFs (including 80-page mobile scans) and classifies document types and school years.",
    intendedPurpose: "Make scanned parent uploads searchable for advocates.",
    plainLanguageExplanation: "Reads text off scanned photos of paper IEPs so advocates can search and copy wording.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "on_device_only",
    requiredCapabilities: ["ocr", "classification"],
    approvedProviders: ["ollama", "local_server", "cloudflare_workers_ai", "openai"],
    approvedModels: ["llava-local", "@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/meta/llama-3.2-11b-vision-instruct"],
    dataCategories: ["original_files", "original_page_images", "extracted_text", "processing_metadata"],
    possibleDestinations: ["Company Local Processor", "Approved Cloud Vision OCR"],
    localHardwareRequirement: "16 GB+ RAM with local vision/OCR model",
    supportsBackgroundProcessing: true,
    audience: "both",
    requiredPermission: "vault.ocr",
    estimatedCostPerRunCents: 8,
    estimatedMonthlyRuns: 60,
    subOperations: ["Camera Scanner Searchable PDF OCR", "Scanned PDF Fallback OCR", "Automatic IEP/Eval Type Tagging"],
    preview: {
      previewTitle: "Document Vault OCR preview",
      previewKind: "generic_panel",
      headline: "Searchable text layer added across 24 scanned IEP pages.",
      sourceMeta: "Parent Upload · Searchable PDF archived in Vault",
      rightBadgeLocal: "Queued for local OCR",
      rightBadgeCloud: "Cloud Vision OCR",
      rightBadgeEither: "Local OCR preferred",
      rightBadgeOff: "OCR disabled (image PDF kept)",
      impactLocal: "Parent scans save cleanly to the Vault and wait for your local worker to build the searchable text layer.",
      impactCloud: "Approved cloud Vision OCR builds searchable text automatically in the background.",
      impactEither: "Runs on your local worker when online; obeys fallback policy otherwise.",
      impactOff: "Image PDFs are still saved intact to the Document Vault without automated OCR.",
    },
  },
  {
    featureId: "bill_guardian_ai_matching",
    displayName: "Bill Guardian AI vendor matching & reporting",
    shortLabel: "Bill Guardian AI",
    pageId: "PG-022",
    module: "Bill Guardian & Operations",
    category: "additional_processing",
    primaryInRoutingBank: false,
    description: "Optional AI assistance for matching ambiguous bank CSV descriptions to recurring practice bills.",
    intendedPurpose: "Reduce manual bookkeeping reconciliation effort (contains zero student records).",
    plainLanguageExplanation: "Matches unfamiliar bank statement names to your company’s recurring software bills.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "cloud_only",
    requiredCapabilities: ["classification", "inference"],
    approvedProviders: ["cloudflare_workers_ai", "openai", "ollama"],
    approvedModels: ["@cf/meta/llama-3.1-8b-instruct", "gpt-4o-mini", "llama3.1:8b"],
    dataCategories: ["processing_metadata"],
    possibleDestinations: ["Approved Cloud AI", "Company Local Processor"],
    localHardwareRequirement: "8 GB+ RAM",
    supportsBackgroundProcessing: false,
    audience: "staff",
    requiredPermission: "billing.manage",
    estimatedCostPerRunCents: 1,
    estimatedMonthlyRuns: 15,
    subOperations: ["Vendor Alias Matching", "Fee Increase Anomaly Summary"],
    preview: {
      previewTitle: "Bill Guardian preview",
      previewKind: "generic_panel",
      headline: "Matched “OPENPHONE*QUO” → Quo recurring bill (+$4 variance).",
      sourceMeta: "Company billing data only · No student records",
      rightBadgeLocal: "Local matching",
      rightBadgeCloud: "Cloud matching",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "Deterministic rules only",
      impactLocal: "Runs vendor alias matching on local hardware.",
      impactCloud: "Uses approved cloud model for ambiguous statement lines; contains zero student PII.",
      impactEither: "Uses preferred destination with zero student data involvement.",
      impactOff: "Deterministic alias matching and manual review still work normally.",
    },
  },
  {
    featureId: "background_automations_ai",
    displayName: "AI-powered automations, diagnostics & memory sync",
    shortLabel: "Automations & Myco AI",
    pageId: "PG-013",
    module: "Automations, AI Connections & Myco",
    category: "additional_processing",
    primaryInRoutingBank: false,
    description: "Controls AI-powered automation steps, custom AI Connection buttons (PG-032), and external Myco memory synchronization.",
    intendedPurpose: "Gate all secondary automated AI workflows under centralized company policy.",
    plainLanguageExplanation: "Controls whether automated rules, custom AI buttons, and Myco sync can call AI.",
    supportedModes: ["on_device_only", "cloud_only", "either", "off"],
    defaultMode: "off",
    requiredCapabilities: ["inference"],
    approvedProviders: ["ollama", "lm_studio", "cloudflare_workers_ai", "openai", "anthropic"],
    approvedModels: ["llama3.1:8b", "@cf/meta/llama-3.1-8b-instruct"],
    dataCategories: ["processing_metadata", "generated_recommendations"],
    possibleDestinations: ["Company Local Processor", "Approved Cloud AI"],
    localHardwareRequirement: "8 GB+ RAM",
    supportsBackgroundProcessing: true,
    audience: "staff",
    requiredPermission: "automations.manage",
    estimatedCostPerRunCents: 2,
    estimatedMonthlyRuns: 50,
    subOperations: ["Custom AI Connection Buttons (PG-032)", "Call Log AI Summaries", "Myco External Memory Sync", "AI Reporting Assist"],
    preview: {
      previewTitle: "Automations & AI Buttons preview",
      previewKind: "generic_panel",
      headline: "Background AI automations obey live company policy at execution time.",
      sourceMeta: "Policy re-checked before every job executes",
      rightBadgeLocal: "Local queue only",
      rightBadgeCloud: "Approved cloud jobs",
      rightBadgeEither: "Local preferred",
      rightBadgeOff: "AI automations paused",
      impactLocal: "Background AI tasks execute only on your authorized local worker.",
      impactCloud: "Approved cloud AI executes enabled automation steps within monthly budget caps.",
      impactEither: "Routes locally when connected and re-checks fallback policy at run time.",
      impactOff: "AI automation actions pause safely while standard non-AI emails and tasks continue.",
    },
  },
];

export const PRIMARY_ROUTING_FEATURES: readonly AiFeatureDefinition[] =
  AI_FEATURE_REGISTRY.filter((f) => f.primaryInRoutingBank);

export const EXPANDABLE_SECONDARY_FEATURES: readonly AiFeatureDefinition[] =
  AI_FEATURE_REGISTRY.filter((f) => !f.primaryInRoutingBank);

const FEATURE_MAP = new Map<string, AiFeatureDefinition>(
  AI_FEATURE_REGISTRY.map((f) => [f.featureId, f])
);

export function getRegisteredAiFeature(featureId: string): AiFeatureDefinition | null {
  return FEATURE_MAP.get(featureId) ?? null;
}

export function isRegisteredAiFeature(featureId: string): boolean {
  return FEATURE_MAP.has(featureId);
}

/** Supported provider catalog with honest adapter implementation flags */
export interface ProviderCatalogEntry {
  providerId: string;
  displayName: string;
  category: "llm" | "ocr" | "stt" | "tts" | "embeddings";
  location: "local" | "cloud";
  adapterImplemented: boolean;
  adapterStatusLabel: string;
  defaultModels: string[];
  defaultEndpointUrl: string;
  supportsCompanyApiKey: boolean;
  supportsPlatformManaged: boolean;
  notes: string;
}

export const AI_PROVIDER_CATALOG: readonly ProviderCatalogEntry[] = [
  {
    providerId: "cloudflare_workers_ai",
    displayName: "Cloudflare Workers AI",
    category: "llm",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: [
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      "@cf/meta/llama-3.1-8b-instruct",
      "@cf/meta/llama-4-scout-17b-16e-instruct",
      "@cf/baai/bge-base-en-v1.5",
      "@cf/openai/whisper",
      "@cf/deepgram/aura-1",
    ],
    defaultEndpointUrl: "https://api.cloudflare.com/client/v4/accounts/{accountId}/ai",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: true,
    notes: "Native Cloudflare Workers AI binding & REST adapter for LLM, Vision OCR, Whisper STT, embeddings, and Aura TTS.",
  },
  {
    providerId: "openai",
    displayName: "OpenAI",
    category: "llm",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: ["gpt-4o-mini", "gpt-4o", "whisper-1", "gpt-4o-mini-tts", "text-embedding-3-small"],
    defaultEndpointUrl: "https://api.openai.com/v1",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: true,
    notes: "Supports chat completions, structured JSON schemas, Whisper transcription, and neural TTS.",
  },
  {
    providerId: "anthropic",
    displayName: "Anthropic (Claude)",
    category: "llm",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: ["claude-sonnet-4-20250514", "claude-3-5-haiku-latest"],
    defaultEndpointUrl: "https://api.anthropic.com/v1/messages",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: false,
    notes: "Company-owned API key adapter for Claude Messages API.",
  },
  {
    providerId: "google_gemini",
    displayName: "Google Gemini",
    category: "llm",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: ["gemini-2.5-flash", "gemini-2.5-pro"],
    defaultEndpointUrl: "https://generativelanguage.googleapis.com/v1beta",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: false,
    notes: "Company-owned Gemini API adapter supporting OpenAI-compatible & native REST endpoints.",
  },
  {
    providerId: "azure_openai",
    displayName: "Azure OpenAI (Enterprise Hosted)",
    category: "llm",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: ["gpt-4o-mini-deployment", "gpt-4o-deployment"],
    defaultEndpointUrl: "https://{resource}.openai.azure.com/openai/deployments/{deployment}",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: false,
    notes: "Enterprise tenant-isolated Azure OpenAI deployment adapter requiring company endpoint + API key.",
  },
  {
    providerId: "ollama",
    displayName: "Ollama (Local Device / Server)",
    category: "llm",
    location: "local",
    adapterImplemented: true,
    adapterStatusLabel: "Live Pull-Worker Adapter",
    defaultModels: ["llama3.1:8b", "qwen2.5:14b", "llava:13b", "nomic-embed-text"],
    defaultEndpointUrl: "http://127.0.0.1:11434",
    supportsCompanyApiKey: false,
    supportsPlatformManaged: false,
    notes: "Executes strictly via authenticated outbound pull-worker on company-owned hardware; zero inbound ports.",
  },
  {
    providerId: "lm_studio",
    displayName: "LM Studio (Local OpenAI-Compatible)",
    category: "llm",
    location: "local",
    adapterImplemented: true,
    adapterStatusLabel: "Live Pull-Worker Adapter",
    defaultModels: ["local-model", "qwen2.5-14b-instruct", "llama-3.1-8b-instruct"],
    defaultEndpointUrl: "http://127.0.0.1:1234/v1",
    supportsCompanyApiKey: false,
    supportsPlatformManaged: false,
    notes: "Compatible local OpenAI-format inference server polled by company local worker.",
  },
  {
    providerId: "local_server",
    displayName: "Self-Hosted Inference (vLLM / llama.cpp)",
    category: "llm",
    location: "local",
    adapterImplemented: true,
    adapterStatusLabel: "Live Pull-Worker Adapter",
    defaultModels: ["self-hosted-llama-70b", "self-hosted-qwen-32b"],
    defaultEndpointUrl: "http://127.0.0.1:8000/v1",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: false,
    notes: "Company-owned self-hosted OpenAI-compatible inference endpoint.",
  },
  {
    providerId: "local_whisper",
    displayName: "Local Whisper Speech Recognition",
    category: "stt",
    location: "local",
    adapterImplemented: true,
    adapterStatusLabel: "Pull-Worker STT Adapter",
    defaultModels: ["whisper-small-en", "whisper-large-v3"],
    defaultEndpointUrl: "http://127.0.0.1:8085/inference",
    supportsCompanyApiKey: false,
    supportsPlatformManaged: false,
    notes: "Local speech-to-text executed via company pull-worker so raw meeting audio never leaves the network.",
  },
  {
    providerId: "local_piper_tts",
    displayName: "Local Piper / Browser Neural TTS",
    category: "tts",
    location: "local",
    adapterImplemented: true,
    adapterStatusLabel: "Local Voice Adapter",
    defaultModels: ["piper-en-gb-alan", "browser-speech-synthesis"],
    defaultEndpointUrl: "http://127.0.0.1:5000/api/tts",
    supportsCompanyApiKey: false,
    supportsPlatformManaged: false,
    notes: "On-device text-to-speech with browser Web Speech fallback; zero external audio calls.",
  },
  {
    providerId: "elevenlabs",
    displayName: "ElevenLabs Cloud Voice",
    category: "tts",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: ["eleven_turbo_v2_5", "eleven_multilingual_v2"],
    defaultEndpointUrl: "https://api.elevenlabs.io/v1",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: true,
    notes: "Cloud voice narration strictly blocked when Voice narration is On-device only or Off.",
  },
  {
    providerId: "assemblyai",
    displayName: "AssemblyAI Streaming STT",
    category: "stt",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: ["assemblyai-universal-v3"],
    defaultEndpointUrl: "https://streaming.assemblyai.com/v3",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: true,
    notes: "Real-time meeting transcription strictly gated behind Meeting transcription cloud permission.",
  },
  {
    providerId: "deepgram",
    displayName: "Deepgram Nova-3 STT",
    category: "stt",
    location: "cloud",
    adapterImplemented: true,
    adapterStatusLabel: "Live Adapter",
    defaultModels: ["nova-3"],
    defaultEndpointUrl: "https://api.deepgram.com/v1/listen",
    supportsCompanyApiKey: true,
    supportsPlatformManaged: true,
    notes: "Recorded meeting audio transcription strictly gated behind Meeting transcription cloud permission.",
  },
];
