/**
 * Outbound Local AI Pull-Worker Client Engine (Scope A)
 *
 * Connects outbound over HTTPS to `/api/rre-worker/*` using Bearer authentication,
 * fetches leased source artifacts via short-lived scoped grants (`x-rre-worker-grant`),
 * runs inference/OCR/extraction strictly on the local LLM runtime (Ollama / LM Studio /
 * llama.cpp / OpenAI-compatible localhost server), and submits structured outputs back
 * to `/api/rre-worker/complete` or `/api/rre-worker/fail` with zero external cloud calls.
 */
import type { RreJobStepCapability, RreJobStepRecord } from "../../db/rreJobs";
import type { StructuredInferenceRequest } from "../aiGateway/types";
import { executeLeasedRreStep } from "./orchestrator";
import type { RreNormalizedSourceDoc } from "./types";

export interface LocalPullWorkerConfig {
  crmBaseUrl: string;
  workerToken: string;
  workerId: string;
  localLlmBaseUrl?: string;
  localLlmModel?: string;
  capabilities?: RreJobStepCapability[];
  /** Custom HTTP transport (defaults to global fetch; injectable in tests to drive `handleRreWorkerRequest` directly). */
  fetchFn?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  /** Optional local inference executor (defaults to calling `localLlmBaseUrl` OpenAI-compatible localhost API). */
  localWorkerExecutor?: StructuredInferenceRequest<any>["localWorkerExecutor"];
  /** Optional preloaded docs for deterministic local worker integration testing. */
  documentsOverride?: RreNormalizedSourceDoc[];
}

export function createLocalOpenAiCompatibleExecutor(params: {
  baseUrl: string;
  model: string;
  fetchFn?: typeof fetch;
}): NonNullable<StructuredInferenceRequest<any>["localWorkerExecutor"]> {
  const endpoint = `${params.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const transport = params.fetchFn ?? fetch;

  return async (req) => {
    const res = await transport(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: req.model || params.model,
        messages: req.messages,
        temperature: req.temperature ?? 0.1,
        max_tokens: req.maxTokens ?? 4096,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Local LLM endpoint error ${res.status}: ${errText}`);
    }
    const json = (await res.json()) as any;
    const rawText = String(json?.choices?.[0]?.message?.content ?? "");
    return {
      rawText,
      provider: "local_llm_http",
      model: String(json?.model || params.model),
      promptTokens: json?.usage?.prompt_tokens,
      completionTokens: json?.usage?.completion_tokens,
    };
  };
}

/**
 * Runs one complete outbound poll-claim-heartbeat-execute-submit cycle of the Local AI Pull-Worker.
 */
export async function runLocalPullWorkerPollOnce(config: LocalPullWorkerConfig): Promise<{
  claimed: boolean;
  stepId?: number;
  stepKey?: string;
  status?: string;
}> {
  const transport = config.fetchFn ?? fetch;
  const baseUrl = config.crmBaseUrl.replace(/\/+$/, "");
  const authHeaders = {
    "content-type": "application/json",
    authorization: `Bearer ${config.workerToken}`,
  };

  // 1. Outbound claim
  const claimRes = await transport(`${baseUrl}/api/rre-worker/claim`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      workerId: config.workerId,
      capabilities: config.capabilities ?? ["ocr", "extract", "infer", "embed", "compile"],
    }),
  });
  if (!claimRes.ok) {
    const txt = await claimRes.text().catch(() => "");
    throw new Error(`Worker claim failed (${claimRes.status}): ${txt}`);
  }

  const claimJson = (await claimRes.json()) as { step: RreJobStepRecord | null };
  const step = claimJson.step;
  if (!step) {
    return { claimed: false };
  }

  // 2. Heartbeat lease before processing
  await transport(`${baseUrl}/api/rre-worker/heartbeat`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      stepId: step.id,
      workerId: config.workerId,
      leaseToken: step.leaseToken,
      extendSec: 120,
    }),
  });

  // 3. Request short-lived scoped artifact grant if step payload references a fileKey
  let parsedPayload: Record<string, unknown> = {};
  try {
    parsedPayload = JSON.parse(step.payloadJson || "{}");
  } catch {}
  if (typeof parsedPayload.fileKey === "string" && parsedPayload.fileKey.trim()) {
    const grantRes = await transport(`${baseUrl}/api/rre-worker/artifact-grant`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        stepId: step.id,
        workerId: config.workerId,
        leaseToken: step.leaseToken,
        fileKey: parsedPayload.fileKey,
      }),
    });
    if (!grantRes.ok) {
      const errText = await grantRes.text().catch(() => "");
      await transport(`${baseUrl}/api/rre-worker/fail`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          stepId: step.id,
          workerId: config.workerId,
          leaseToken: step.leaseToken,
          errorCode: "ARTIFACT_GRANT_FAILED",
          errorMessage: `Unable to obtain scoped artifact grant: ${errText}`,
          retryable: true,
        }),
      });
      return { claimed: true, stepId: step.id, stepKey: step.stepKey, status: "failed" };
    }
  }

  // 4. Execute strictly locally using configured local LLM endpoint or injected local executor
  const localExec =
    config.localWorkerExecutor ??
    (config.localLlmBaseUrl
      ? createLocalOpenAiCompatibleExecutor({
          baseUrl: config.localLlmBaseUrl,
          model: config.localLlmModel || "llama3.1:8b",
          fetchFn: config.fetchFn as any,
        })
      : undefined);

  const outcome = await executeLeasedRreStep(step, {
    documentsOverride: config.documentsOverride,
    localWorkerExecutor: localExec,
    enableAiSynthesis: Boolean(localExec),
  });

  return {
    claimed: true,
    stepId: step.id,
    stepKey: step.stepKey,
    status: outcome.step.status,
  };
}
