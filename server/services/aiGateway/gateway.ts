/**
 * Provider-Independent AI Processing Gateway
 *
 * Unified entry point for all Records Review Engine AI capabilities:
 *  - `ocr`
 *  - `embeddings`
 *  - `extraction`
 *  - `inference`
 *  - `document_analysis`
 *  - `telemetry` (strictly internal, zero student PII)
 *
 * Guarantees:
 *  - Strict fail-closed enforcement in `local_only_ai` and local-pinned `controlled_hybrid` capabilities.
 *  - Standardized JSON schema / Zod validation with bounded same-target repair retry.
 *  - Zero silent fallback to Cloudflare Workers AI, OpenAI, or any external AI API.
 */
import { CF_MODELS, invokeLLM, type Message } from "../../_core/llm";
import { tryScannedPdfImageOcr, tryWorkersAiToMarkdown } from "../pdfOcrFallback";
import {
  assertCloudCallPermitted,
  getRreAiPolicyConfig,
  resolveExecutionTargetForCapability,
} from "./policyStore";
import {
  AiGatewayError,
  type AiExecutionTarget,
  type AiProcessingCapability,
  type AiTelemetryRecord,
  type EmbeddingRequest,
  type EmbeddingResult,
  type OcrExtractionRequest,
  type OcrExtractionResult,
  type RreAiPolicyConfig,
  type StructuredInferenceRequest,
  type StructuredInferenceResult,
} from "./types";

const MAX_TELEMETRY_BUFFER = 200;
const internalTelemetryBuffer: AiTelemetryRecord[] = [];

const ALLOWED_TELEMETRY_KEYS = new Set<string>([
  "capability",
  "executionTarget",
  "provider",
  "model",
  "durationMs",
  "promptTokens",
  "completionTokens",
  "success",
  "errorCode",
  "recordedAt",
]);

/**
 * Records strictly non-PII operational telemetry internally.
 * Rejects any payload containing unapproved fields (e.g., prompt text, student PII, excerpts)
 * and never transmits telemetry to external cloud AI providers.
 */
export function recordAiTelemetry(record: AiTelemetryRecord): AiTelemetryRecord {
  const keys = Object.keys(record as unknown as Record<string, unknown>);
  for (const key of keys) {
    if (!ALLOWED_TELEMETRY_KEYS.has(key)) {
      throw new AiGatewayError({
        code: "TELEMETRY_PII_REJECTED",
        capability: "telemetry",
        routingMode: "local_only_ai",
        message: `Rejected non-allowlisted telemetry field '${key}'. Only strictly non-PII operational metrics are permitted.`,
      });
    }
  }

  const sanitized: AiTelemetryRecord = {
    capability: record.capability,
    executionTarget: record.executionTarget,
    provider: String(record.provider || "unknown").slice(0, 64),
    model: String(record.model || "unknown").slice(0, 128),
    durationMs: Math.max(0, Math.round(Number(record.durationMs) || 0)),
    promptTokens:
      typeof record.promptTokens === "number" && Number.isFinite(record.promptTokens)
        ? Math.max(0, Math.round(record.promptTokens))
        : null,
    completionTokens:
      typeof record.completionTokens === "number" && Number.isFinite(record.completionTokens)
        ? Math.max(0, Math.round(record.completionTokens))
        : null,
    success: Boolean(record.success),
    errorCode: record.errorCode ?? null,
    recordedAt: record.recordedAt || new Date().toISOString(),
  };

  internalTelemetryBuffer.push(sanitized);
  if (internalTelemetryBuffer.length > MAX_TELEMETRY_BUFFER) {
    internalTelemetryBuffer.splice(0, internalTelemetryBuffer.length - MAX_TELEMETRY_BUFFER);
  }
  return sanitized;
}

export function getInternalAiTelemetryLog(): AiTelemetryRecord[] {
  return [...internalTelemetryBuffer];
}

export function clearInternalAiTelemetryLogForTests(): void {
  internalTelemetryBuffer.length = 0;
}

/** Extracts raw JSON string from markdown fences or prose wrapping. */
export function extractJsonCandidate(rawText: string): string {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return "";

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]?.trim()) {
    return fenceMatch[1].trim();
  }

  const firstObj = trimmed.indexOf("{");
  const lastObj = trimmed.lastIndexOf("}");
  const firstArr = trimmed.indexOf("[");
  const lastArr = trimmed.lastIndexOf("]");

  if (firstArr >= 0 && lastArr > firstArr && (firstObj === -1 || firstArr < firstObj)) {
    return trimmed.slice(firstArr, lastArr + 1).trim();
  }
  if (firstObj >= 0 && lastObj > firstObj) {
    return trimmed.slice(firstObj, lastObj + 1).trim();
  }

  return trimmed;
}

function parseAndValidate<T>(
  rawText: string,
  schema: StructuredInferenceRequest<T>["schema"]
): { ok: true; data: T } | { ok: false; reason: string } {
  const candidate = extractJsonCandidate(rawText);
  if (!candidate) {
    return { ok: false, reason: "Model returned empty output instead of JSON." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch (err: any) {
    return { ok: false, reason: `Invalid JSON syntax: ${err?.message || "parse error"}` };
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 6)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    return { ok: false, reason: `Schema validation failed: ${issues}` };
  }
  return { ok: true, data: result.data };
}

async function resolvePolicyAndTarget(
  capability: AiProcessingCapability,
  policyOverride?: RreAiPolicyConfig
): Promise<{ policy: RreAiPolicyConfig; target: AiExecutionTarget }> {
  const policy = policyOverride ?? (await getRreAiPolicyConfig());
  const target = resolveExecutionTargetForCapability(capability, policy);
  if (target === "internal_non_pii_only") {
    throw new AiGatewayError({
      code: "LOCAL_ONLY_FAIL_CLOSED",
      capability,
      routingMode: policy.aiRoutingMode,
      message: `Capability '${capability}' cannot execute on an external target.`,
    });
  }
  return { policy, target };
}

/**
 * Executes structured inference / extraction / document_analysis with strict Zod validation,
 * bounded same-target repair retry, and fail-closed Scope A routing enforcement.
 */
export async function invokeStructuredWithSchema<T>(
  req: StructuredInferenceRequest<T>
): Promise<StructuredInferenceResult<T>> {
  const startedAt = Date.now();
  const { policy, target } = await resolvePolicyAndTarget(req.capability, req.policyOverride);
  const maxRepairs = Math.max(0, Math.min(2, req.maxRepairAttempts ?? 1));

  const runOnTarget = async (
    messages: Message[]
  ): Promise<{
    rawText: string;
    provider: string;
    model: string;
    promptTokens: number | null;
    completionTokens: number | null;
  }> => {
    const basePayload = {
      capability: req.capability,
      schema: req.schema,
      jsonSchema: req.jsonSchema,
      messages,
      model: req.model,
      temperature: req.temperature ?? 0.1,
      maxTokens: req.maxTokens ?? 4096,
      maxRepairAttempts: maxRepairs,
      policyOverride: policy,
    };

    if (target === "local_worker") {
      if (!req.localWorkerExecutor) {
        throw new AiGatewayError({
          code: "LOCAL_WORKER_UNAVAILABLE",
          capability: req.capability,
          routingMode: policy.aiRoutingMode,
          retryable: true,
          message: `Local AI worker is required for capability '${req.capability}' under '${policy.aiRoutingMode}' mode, but no local worker executor is connected. Failing closed with zero cloud fallback.`,
        });
      }
      const res = await req.localWorkerExecutor(basePayload);
      return {
        rawText: res.rawText,
        provider: res.provider || "local_worker",
        model: res.model || req.model || "local-model",
        promptTokens: res.promptTokens ?? null,
        completionTokens: res.completionTokens ?? null,
      };
    }

    // Cloud path — strictly assert cloud permission before invocation
    await assertCloudCallPermitted(req.capability, policy);
    if (req.cloudExecutor) {
      const res = await req.cloudExecutor(basePayload);
      return {
        rawText: res.rawText,
        provider: res.provider || "cloudflare_workers_ai",
        model: res.model || req.model || CF_MODELS.DEEP,
        promptTokens: res.promptTokens ?? null,
        completionTokens: res.completionTokens ?? null,
      };
    }

    const llmRes = await invokeLLM({
      capability: req.capability,
      messages,
      model: req.model || CF_MODELS.DEEP,
      temperature: req.temperature ?? 0.1,
      max_tokens: req.maxTokens ?? 4096,
      response_format: req.jsonSchema
        ? { type: "json_schema", json_schema: req.jsonSchema }
        : { type: "json_object" },
    });

    const rawContent = llmRes?.choices?.[0]?.message?.content;
    const rawText =
      typeof rawContent === "string"
        ? rawContent
        : Array.isArray(rawContent)
        ? rawContent
            .map((p) => (p.type === "text" ? p.text : ""))
            .join("\n")
        : "";

    return {
      rawText,
      provider: llmRes.id.startsWith("cf-ai-") ? "cloudflare_workers_ai" : "cloud_llm",
      model: llmRes.model || req.model || CF_MODELS.DEEP,
      promptTokens: llmRes.usage?.prompt_tokens ?? null,
      completionTokens: llmRes.usage?.completion_tokens ?? null,
    };
  };

  let lastProvider = target === "local_worker" ? "local_worker" : "cloudflare_workers_ai";
  let lastModel = req.model || (target === "local_worker" ? "local-model" : CF_MODELS.DEEP);
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let hasTokenCounts = false;

  try {
    let activeMessages = [...req.messages];
    let lastValidationReason = "";

    for (let attempt = 0; attempt <= maxRepairs; attempt++) {
      const execution = await runOnTarget(activeMessages);
      lastProvider = execution.provider;
      lastModel = execution.model;
      if (typeof execution.promptTokens === "number") {
        totalPromptTokens += execution.promptTokens;
        hasTokenCounts = true;
      }
      if (typeof execution.completionTokens === "number") {
        totalCompletionTokens += execution.completionTokens;
        hasTokenCounts = true;
      }

      const validated = parseAndValidate(execution.rawText, req.schema);
      if (validated.ok) {
        const durationMs = Date.now() - startedAt;
        recordAiTelemetry({
          capability: req.capability,
          executionTarget: target,
          provider: lastProvider,
          model: lastModel,
          durationMs,
          promptTokens: hasTokenCounts ? totalPromptTokens : null,
          completionTokens: hasTokenCounts ? totalCompletionTokens : null,
          success: true,
          errorCode: null,
          recordedAt: new Date().toISOString(),
        });

        return {
          data: validated.data,
          executionTarget: target,
          provider: lastProvider,
          model: lastModel,
          repaired: attempt > 0,
          durationMs,
          promptTokens: hasTokenCounts ? totalPromptTokens : null,
          completionTokens: hasTokenCounts ? totalCompletionTokens : null,
        };
      }

      lastValidationReason = validated.reason;
      if (attempt < maxRepairs) {
        activeMessages = [
          ...req.messages,
          { role: "assistant", content: execution.rawText || "{}" },
          {
            role: "user",
            content: `Your previous response did not match the required JSON schema (${lastValidationReason}). Return ONLY valid JSON matching the exact required structure, with no markdown prose.`,
          },
        ];
      }
    }

    throw new AiGatewayError({
      code: "SCHEMA_VALIDATION_FAILED",
      capability: req.capability,
      routingMode: policy.aiRoutingMode,
      retryable: false,
      message: `Structured output validation failed after ${maxRepairs + 1} attempt(s): ${lastValidationReason}`,
    });
  } catch (err: any) {
    const gatewayErr =
      err instanceof AiGatewayError
        ? err
        : new AiGatewayError({
            code: "PROVIDER_ERROR",
            capability: req.capability,
            routingMode: policy.aiRoutingMode,
            retryable: true,
            message: err?.message || "AI provider execution failed",
          });

    recordAiTelemetry({
      capability: req.capability,
      executionTarget: target,
      provider: lastProvider,
      model: lastModel,
      durationMs: Date.now() - startedAt,
      promptTokens: hasTokenCounts ? totalPromptTokens : null,
      completionTokens: hasTokenCounts ? totalCompletionTokens : null,
      success: false,
      errorCode: gatewayErr.code,
      recordedAt: new Date().toISOString(),
    });
    throw gatewayErr;
  }
}

/** Explicit document-analysis entry point mapped to the `document_analysis` capability. */
export async function analyzeDocumentStructured<T>(
  req: Omit<StructuredInferenceRequest<T>, "capability">
): Promise<StructuredInferenceResult<T>> {
  return invokeStructuredWithSchema({
    ...req,
    capability: "document_analysis",
  });
}

/**
 * OCR Extraction Gateway (`ocr` capability).
 * Strictly enforces fail-closed Scope A routing — zero cloud fallback in `local_only_ai`.
 */
export async function extractOcrPages(
  req: OcrExtractionRequest
): Promise<OcrExtractionResult> {
  const startedAt = Date.now();
  const { policy, target } = await resolvePolicyAndTarget("ocr", req.policyOverride);

  try {
    if (target === "local_worker") {
      if (!req.localWorkerExecutor) {
        throw new AiGatewayError({
          code: "LOCAL_WORKER_UNAVAILABLE",
          capability: "ocr",
          routingMode: policy.aiRoutingMode,
          retryable: true,
          message:
            "Local AI worker is required for OCR under current policy, but no local worker is connected. Failing closed without cloud OCR fallback.",
        });
      }
      const res = await req.localWorkerExecutor(req.pages);
      const durationMs = Date.now() - startedAt;
      recordAiTelemetry({
        capability: "ocr",
        executionTarget: "local_worker",
        provider: res.provider || "local_worker_ocr",
        model: res.model || "local-ocr",
        durationMs,
        promptTokens: null,
        completionTokens: null,
        success: true,
        errorCode: null,
        recordedAt: new Date().toISOString(),
      });
      return {
        pages: res.pages,
        executionTarget: "local_worker",
        provider: res.provider || "local_worker_ocr",
        model: res.model || "local-ocr",
        durationMs,
      };
    }

    await assertCloudCallPermitted("ocr", policy);
    if (req.cloudExecutor) {
      const res = await req.cloudExecutor(req.pages);
      const durationMs = Date.now() - startedAt;
      recordAiTelemetry({
        capability: "ocr",
        executionTarget: "cloud",
        provider: res.provider || "cloudflare_workers_ai_ocr",
        model: res.model || "@cf/meta/llama-3.2-11b-vision-instruct",
        durationMs,
        promptTokens: null,
        completionTokens: null,
        success: true,
        errorCode: null,
        recordedAt: new Date().toISOString(),
      });
      return {
        pages: res.pages,
        executionTarget: "cloud",
        provider: res.provider || "cloudflare_workers_ai_ocr",
        model: res.model || "@cf/meta/llama-3.2-11b-vision-instruct",
        durationMs,
      };
    }

    const outPages: Array<{ pageNumber: number; text: string; confidence?: number }> = [];
    for (const page of req.pages) {
      if (page.pdfChunkBytes) {
        const mdMap = await tryWorkersAiToMarkdown(
          page.pdfChunkBytes,
          page.fileName || `page-${page.pageNumber}.pdf`
        );
        const mdText = mdMap.get(page.pageNumber) || mdMap.get(1) || "";
        if (mdText) {
          outPages.push({ pageNumber: page.pageNumber, text: mdText, confidence: 0.85 });
          continue;
        }
        const ocrMap = await tryScannedPdfImageOcr(page.pdfChunkBytes, [page.pageNumber]);
        outPages.push({
          pageNumber: page.pageNumber,
          text: ocrMap.get(page.pageNumber) || "",
          confidence: ocrMap.get(page.pageNumber) ? 0.78 : 0,
        });
      } else {
        outPages.push({ pageNumber: page.pageNumber, text: "", confidence: 0 });
      }
    }

    const durationMs = Date.now() - startedAt;
    recordAiTelemetry({
      capability: "ocr",
      executionTarget: "cloud",
      provider: "cloudflare_workers_ai_ocr",
      model: "@cf/meta/llama-3.2-11b-vision-instruct",
      durationMs,
      promptTokens: null,
      completionTokens: null,
      success: true,
      errorCode: null,
      recordedAt: new Date().toISOString(),
    });
    return {
      pages: outPages,
      executionTarget: "cloud",
      provider: "cloudflare_workers_ai_ocr",
      model: "@cf/meta/llama-3.2-11b-vision-instruct",
      durationMs,
    };
  } catch (err: any) {
    const gatewayErr =
      err instanceof AiGatewayError
        ? err
        : new AiGatewayError({
            code: "PROVIDER_ERROR",
            capability: "ocr",
            routingMode: policy.aiRoutingMode,
            retryable: true,
            message: err?.message || "OCR execution failed",
          });
    recordAiTelemetry({
      capability: "ocr",
      executionTarget: target,
      provider: target === "local_worker" ? "local_worker_ocr" : "cloudflare_workers_ai_ocr",
      model: "ocr",
      durationMs: Date.now() - startedAt,
      promptTokens: null,
      completionTokens: null,
      success: false,
      errorCode: gatewayErr.code,
      recordedAt: new Date().toISOString(),
    });
    throw gatewayErr;
  }
}

const DEFAULT_CF_EMBEDDING_MODEL = "@cf/baai/bge-base-en-v1.5";

/**
 * Embedding Generation Gateway (`embeddings` capability).
 * Strictly enforces fail-closed Scope A routing — zero cloud fallback in `local_only_ai`.
 */
export async function generateEmbeddings(
  req: EmbeddingRequest
): Promise<EmbeddingResult> {
  const startedAt = Date.now();
  const { policy, target } = await resolvePolicyAndTarget("embeddings", req.policyOverride);
  const model = req.model || DEFAULT_CF_EMBEDDING_MODEL;

  try {
    if (target === "local_worker") {
      if (!req.localWorkerExecutor) {
        throw new AiGatewayError({
          code: "LOCAL_WORKER_UNAVAILABLE",
          capability: "embeddings",
          routingMode: policy.aiRoutingMode,
          retryable: true,
          message:
            "Local AI worker is required for embeddings under current policy, but no local worker is connected. Failing closed without cloud embedding fallback.",
        });
      }
      const res = await req.localWorkerExecutor(req.texts, model);
      const durationMs = Date.now() - startedAt;
      recordAiTelemetry({
        capability: "embeddings",
        executionTarget: "local_worker",
        provider: res.provider || "local_worker_embeddings",
        model: res.model || model,
        durationMs,
        promptTokens: null,
        completionTokens: null,
        success: true,
        errorCode: null,
        recordedAt: new Date().toISOString(),
      });
      return {
        vectors: res.vectors,
        executionTarget: "local_worker",
        provider: res.provider || "local_worker_embeddings",
        model: res.model || model,
        durationMs,
      };
    }

    await assertCloudCallPermitted("embeddings", policy);
    if (req.cloudExecutor) {
      const res = await req.cloudExecutor(req.texts, model);
      const durationMs = Date.now() - startedAt;
      recordAiTelemetry({
        capability: "embeddings",
        executionTarget: "cloud",
        provider: res.provider || "cloudflare_workers_ai",
        model: res.model || model,
        durationMs,
        promptTokens: null,
        completionTokens: null,
        success: true,
        errorCode: null,
        recordedAt: new Date().toISOString(),
      });
      return {
        vectors: res.vectors,
        executionTarget: "cloud",
        provider: res.provider || "cloudflare_workers_ai",
        model: res.model || model,
        durationMs,
      };
    }

    const cfAi = (globalThis as any).__CF_ENV_AI__;
    if (cfAi && typeof cfAi.run === "function") {
      const res = await cfAi.run(model, { text: req.texts });
      const vectors: number[][] = Array.isArray(res?.data) ? res.data : [];
      const durationMs = Date.now() - startedAt;
      recordAiTelemetry({
        capability: "embeddings",
        executionTarget: "cloud",
        provider: "cloudflare_workers_ai",
        model,
        durationMs,
        promptTokens: null,
        completionTokens: null,
        success: true,
        errorCode: null,
        recordedAt: new Date().toISOString(),
      });
      return {
        vectors,
        executionTarget: "cloud",
        provider: "cloudflare_workers_ai",
        model,
        durationMs,
      };
    }

    const cfToken = process.env.CLOUDFLARE_API_TOKEN || "";
    const accountId =
      process.env.CLOUDFLARE_ACCOUNT_ID || "fa65a33e99b08d8202d3afa0b305a1c4";
    if (!cfToken) {
      throw new AiGatewayError({
        code: "PROVIDER_ERROR",
        capability: "embeddings",
        routingMode: policy.aiRoutingMode,
        retryable: false,
        message: "Cloud embeddings provider unavailable (no Workers AI binding or token configured).",
      });
    }

    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${cfToken}`,
        },
        body: JSON.stringify({ text: req.texts }),
      }
    );
    if (!res.ok) {
      throw new Error(`Cloudflare embeddings error ${res.status}`);
    }
    const json = (await res.json()) as { result?: { data?: number[][] } };
    const vectors = Array.isArray(json?.result?.data) ? json.result.data : [];
    const durationMs = Date.now() - startedAt;
    recordAiTelemetry({
      capability: "embeddings",
      executionTarget: "cloud",
      provider: "cloudflare_workers_ai_http",
      model,
      durationMs,
      promptTokens: null,
      completionTokens: null,
      success: true,
      errorCode: null,
      recordedAt: new Date().toISOString(),
    });
    return {
      vectors,
      executionTarget: "cloud",
      provider: "cloudflare_workers_ai_http",
      model,
      durationMs,
    };
  } catch (err: any) {
    const gatewayErr =
      err instanceof AiGatewayError
        ? err
        : new AiGatewayError({
            code: "PROVIDER_ERROR",
            capability: "embeddings",
            routingMode: policy.aiRoutingMode,
            retryable: true,
            message: err?.message || "Embedding generation failed",
          });
    recordAiTelemetry({
      capability: "embeddings",
      executionTarget: target,
      provider: target === "local_worker" ? "local_worker_embeddings" : "cloudflare_workers_ai",
      model,
      durationMs: Date.now() - startedAt,
      promptTokens: null,
      completionTokens: null,
      success: false,
      errorCode: gatewayErr.code,
      recordedAt: new Date().toISOString(),
    });
    throw gatewayErr;
  }
}
