/**
 * Shared Records Review Engine Pipeline Types (Stations 01–09)
 *
 * Single canonical set of input/output contracts shared identically by:
 *   - GUIDED mode
 *   - ASSISTED mode
 *   - FULLY AUTOMATED unattended mode
 *   - Blueprint Call Automatic Preparation Safety Net
 */
import type { RreActorType, RreOperatingMode } from "../../db/rreReviews";
import type {
  RreAiPolicyConfig,
  StructuredInferenceRequest,
} from "../aiGateway/types";
import type { ExternalConcernSignal } from "../../db/parentConcernsRegistry";

export interface RreIndexedPageText {
  pageNumber: number;
  text: string;
  readable: boolean;
  ocrRecovered?: boolean;
}

export interface RreNormalizedSourceDoc {
  fileId: number;
  studentContactId: number;
  fileName: string;
  fileKey: string | null;
  recordGroup:
    | "current_iep"
    | "historical_iep"
    | "school_evaluation"
    | "outside_evaluation"
    | "progress_report"
    | "pwn_notice"
    | "other";
  documentType: string;
  category: string | null;
  documentDate: string | null;
  uploadedAt: string | null;
  isCurrentPlan: boolean;
  status: "ready" | "unavailable" | "unsupported";
  pageCount: number;
  readablePageCount: number;
  unreadablePageCount: number;
  ocrRecoveredPageCount: number;
  pages: RreIndexedPageText[];
  fullText: string;
  warningMessage: string | null;
}

export interface RreStation1IntakeOutput {
  studentContactId: number;
  studentFullName: string;
  parentContactId: number | null;
  caseId: string | null;
  siblingStudentIds: number[];
  sourceSnapshotHash: string;
  latestIepFileId: number | null;
  latestIepFileName: string | null;
  latestIepDate: string | null;
  previousIepFileIds: number[];
  evaluationFileIds: number[];
  progressReportFileIds: number[];
  pwnFileIds: number[];
  documents: Array<{
    fileId: number;
    fileName: string;
    fileKey: string | null;
    recordGroup: RreNormalizedSourceDoc["recordGroup"];
    documentType: string;
    documentDate: string | null;
    uploadedAt: string | null;
    status: RreNormalizedSourceDoc["status"];
    pageCount: number;
    readablePageCount: number;
    unreadablePageCount: number;
    warningMessage: string | null;
  }>;
  bucketCounts: {
    currentIep: number;
    previousIeps: number;
    evaluations: number;
    progressReports: number;
    pwnsAndNotices: number;
    parentConcerns: number;
  };
  missingRecords: Array<{
    code: string;
    label: string;
    severity: "unsupported" | "clarify";
    detail: string;
  }>;
  unreadableRecords: Array<{
    fileId: number;
    fileName: string;
    reason: string;
  }>;
  newDocumentsDetected: Array<{
    fileId: number;
    fileName: string;
    uploadedAt: string | null;
  }>;
  readinessPercent: number;
  preparedAt: string;
}

export interface RrePipelineExecutionOptions {
  reviewId: number;
  studentContactId: number;
  operatingMode: RreOperatingMode;
  actorType: RreActorType;
  actorUserId?: number | null;
  actorName: string;
  /** Optional synthetic/preloaded documents for deterministic testing or local-worker payloads. */
  documentsOverride?: RreNormalizedSourceDoc[];
  /** Optional extra parent concern signals (emails/calls/transcripts) for testing or external triggers. */
  extraConcernSignals?: ExternalConcernSignal[];
  /** Optional AI policy override (defaults to active Scope A config in DB). */
  policyOverride?: RreAiPolicyConfig;
  /** Optional local worker inference callback (for local_only_ai execution tests & worker runtime). */
  localWorkerExecutor?: StructuredInferenceRequest<any>["localWorkerExecutor"];
  /** Optional cloud executor override for testing. */
  cloudExecutor?: StructuredInferenceRequest<any>["cloudExecutor"];
  /** Whether to invoke AI Gateway structured synthesis (enforcing Scope A fail-closed rules). */
  enableAiSynthesis?: boolean;
  /** Optional prior snapshot hash to detect newly uploaded documents since review started. */
  priorSnapshotHash?: string | null;
  priorFileIds?: number[];
}
