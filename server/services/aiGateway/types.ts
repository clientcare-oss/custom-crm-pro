/**
 * Provider-Independent AI Processing Gateway — Standardized Contracts & Error Types
 *
 * Enforces Scope A (Hosted CRM + Optional Local-Only AI Inference) with strict fail-closed
 * semantics across all 6 AI surfaces:
 *   1. ocr
 *   2. embeddings
 *   3. extraction
 *   4. inference
 *   5. document_analysis
 *   6. telemetry (strictly non-PII, internal only)
 */
import type { z } from "zod";
import type { Message, JsonSchema } from "../../_core/llm";

export type AiCapability =
  | "ocr"
  | "embeddings"
  | "extraction"
  | "inference"
  | "document_analysis"
  | "telemetry";

export type AiProcessingCapability = Exclude<AiCapability, "telemetry">;

export type AiRoutingMode =
  | "cloud_approved"
  | "local_only_ai"
  | "controlled_hybrid";

/**
 * Explicit Scope B boundary — strictly separate from Scope A (`AiRoutingMode`).
 * Enabling `local_only_ai` keeps AI inference local while CRM records remain in hosted storage
 * until future Scope B (offline local storage) is adopted.
 */
export type StorageResidencyMode =
  | "hosted_cloud_storage"
  | "offline_local_storage_future";

export type AiExecutionTarget = "cloud" | "local_worker";

export interface CapabilityRoutingMap {
  ocr: AiExecutionTarget;
  embeddings: AiExecutionTarget;
  extraction: AiExecutionTarget;
  inference: AiExecutionTarget;
  document_analysis: AiExecutionTarget;
  telemetry: "internal_non_pii_only";
}

export interface RreAiPolicyConfig {
  id: number;
  aiRoutingMode: AiRoutingMode;
  storageResidencyMode: StorageResidencyMode;
  failClosedOnLocalUnavailable: boolean;
  capabilityRouting: CapabilityRoutingMap;
  localWorkerLeaseTtlSec: number;
  localWorkerUnavailableTimeoutSec: number;
  autoPrepareBlueprintEnabled: boolean;
  autoPrepareBlueprintLeadHours: number;
  updatedByUserId: number | null;
  updatedAt: string;
}

export interface AdminAiPolicyView extends RreAiPolicyConfig {
  scopeBoundaries: {
    scopeA: {
      name: "AI Inference Boundary";
      activeMode: AiRoutingMode;
      failClosedEnforced: boolean;
      summary: string;
    };
    scopeB: {
      name: "Data Storage Residency Boundary";
      activeMode: StorageResidencyMode;
      localAiImpliesOfflineStorage: false;
      summary: string;
    };
  };
}

export type AiGatewayErrorCode =
  | "LOCAL_ONLY_FAIL_CLOSED"
  | "LOCAL_WORKER_UNAVAILABLE"
  | "SCHEMA_VALIDATION_FAILED"
  | "PROVIDER_ERROR"
  | "TELEMETRY_PII_REJECTED";

export class AiGatewayError extends Error {
  readonly code: AiGatewayErrorCode;
  readonly capability: AiCapability;
  readonly routingMode: AiRoutingMode;
  readonly retryable: boolean;

  constructor(params: {
    code: AiGatewayErrorCode;
    capability: AiCapability;
    routingMode: AiRoutingMode;
    message: string;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = "AiGatewayError";
    this.code = params.code;
    this.capability = params.capability;
    this.routingMode = params.routingMode;
    this.retryable = Boolean(params.retryable);
  }
}

export interface AiTelemetryRecord {
  capability: AiProcessingCapability;
  executionTarget: AiExecutionTarget;
  provider: string;
  model: string;
  durationMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  success: boolean;
  errorCode: AiGatewayErrorCode | null;
  recordedAt: string;
}

export interface StructuredInferenceRequest<T> {
  capability: Exclude<AiProcessingCapability, "ocr" | "embeddings">;
  schema: z.ZodType<T>;
  jsonSchema?: JsonSchema;
  messages: Message[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  maxRepairAttempts?: number;
  policyOverride?: RreAiPolicyConfig;
  localWorkerExecutor?: (
    req: Omit<StructuredInferenceRequest<T>, "localWorkerExecutor" | "cloudExecutor">
  ) => Promise<{ rawText: string; provider: string; model: string; promptTokens?: number; completionTokens?: number }>;
  cloudExecutor?: (
    req: Omit<StructuredInferenceRequest<T>, "localWorkerExecutor" | "cloudExecutor">
  ) => Promise<{ rawText: string; provider: string; model: string; promptTokens?: number; completionTokens?: number }>;
}

export interface StructuredInferenceResult<T> {
  data: T;
  executionTarget: AiExecutionTarget;
  provider: string;
  model: string;
  repaired: boolean;
  durationMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
}

export interface OcrPageInput {
  pageNumber: number;
  imageBytes?: Uint8Array;
  pdfChunkBytes?: Uint8Array;
  fileName?: string;
}

export interface OcrExtractionRequest {
  pages: OcrPageInput[];
  policyOverride?: RreAiPolicyConfig;
  localWorkerExecutor?: (pages: OcrPageInput[]) => Promise<{
    pages: Array<{ pageNumber: number; text: string; confidence?: number }>;
    provider: string;
    model: string;
  }>;
  cloudExecutor?: (pages: OcrPageInput[]) => Promise<{
    pages: Array<{ pageNumber: number; text: string; confidence?: number }>;
    provider: string;
    model: string;
  }>;
}

export interface OcrExtractionResult {
  pages: Array<{ pageNumber: number; text: string; confidence?: number }>;
  executionTarget: AiExecutionTarget;
  provider: string;
  model: string;
  durationMs: number;
}

export interface EmbeddingRequest {
  texts: string[];
  model?: string;
  policyOverride?: RreAiPolicyConfig;
  localWorkerExecutor?: (texts: string[], model?: string) => Promise<{
    vectors: number[][];
    provider: string;
    model: string;
  }>;
  cloudExecutor?: (texts: string[], model?: string) => Promise<{
    vectors: number[][];
    provider: string;
    model: string;
  }>;
}

export interface EmbeddingResult {
  vectors: number[][];
  executionTarget: AiExecutionTarget;
  provider: string;
  model: string;
  durationMs: number;
}
