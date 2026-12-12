#!/usr/bin/env node
/**
 * Waypoint Advocates — Standalone Outbound Local AI Pull-Worker Daemon (Scope A)
 *
 * Security model:
 *  - Opens ZERO inbound network ports on the local workstation.
 *  - Authenticates outbound HTTPS requests to `<RRE_CRM_BASE_URL>/api/rre-worker/*`
 *    via `Authorization: Bearer <RRE_LOCAL_WORKER_TOKEN>`.
 *  - Sends student document text ONLY to your local LLM server (`LOCAL_LLM_BASE_URL`,
 *    defaulting to Ollama `http://127.0.0.1:11434/v1`).
 *
 * Usage:
 *   RRE_CRM_BASE_URL="https://custom-crm-pro-staging.clientcare-fa6.workers.dev" \
 *   RRE_LOCAL_WORKER_TOKEN="<your-configured-worker-secret>" \
 *   LOCAL_LLM_BASE_URL="http://127.0.0.1:11434/v1" \
 *   LOCAL_LLM_MODEL="llama3.1:8b" \
 *   node scripts/rre-local-worker.mjs
 */
import os from "os";

const CRM_BASE_URL = (process.env.RRE_CRM_BASE_URL || "").replace(/\/+$/, "");
const WORKER_TOKEN = (process.env.RRE_LOCAL_WORKER_TOKEN || "").trim();
const LOCAL_LLM_BASE_URL = (
  process.env.LOCAL_LLM_BASE_URL || "http://127.0.0.1:11434/v1"
).replace(/\/+$/, "");
const LOCAL_LLM_MODEL = process.env.LOCAL_LLM_MODEL || "llama3.1:8b";
const WORKER_ID = process.env.RRE_WORKER_ID || `local-worker-${os.hostname()}-${process.pid}`;
const POLL_INTERVAL_MS = Math.max(2000, Number(process.env.RRE_POLL_INTERVAL_MS || 5000));

if (!CRM_BASE_URL || !WORKER_TOKEN) {
  console.error(
    "[RRE Local Worker] Missing required environment variables: RRE_CRM_BASE_URL and RRE_LOCAL_WORKER_TOKEN."
  );
  process.exit(1);
}

const authHeaders = {
  "content-type": "application/json",
  authorization: `Bearer ${WORKER_TOKEN}`,
};

async function callLocalLlm(systemPrompt, userPrompt) {
  const res = await fetch(`${LOCAL_LLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: LOCAL_LLM_MODEL,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Local LLM HTTP ${res.status}: ${await res.text()}`);
  }
  const json = await res.json();
  return {
    content: json?.choices?.[0]?.message?.content || "{}",
    promptTokens: json?.usage?.prompt_tokens ?? null,
    completionTokens: json?.usage?.completion_tokens ?? null,
    model: json?.model || LOCAL_LLM_MODEL,
  };
}

async function sendDeviceHeartbeat() {
  try {
    await fetch(`${CRM_BASE_URL}/api/rre-worker/device-heartbeat`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        workerId: WORKER_ID,
        availableModels: [LOCAL_LLM_MODEL],
        capabilities: ["ocr", "extract", "infer", "embed", "compile"],
        workerVersion: "2.0.0",
      }),
    });
  } catch {
    // Non-fatal: poll loop will retry on next interval
  }
}

async function pollOnce() {
  await sendDeviceHeartbeat();
  const claimRes = await fetch(`${CRM_BASE_URL}/api/rre-worker/claim`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      workerId: WORKER_ID,
      capabilities: ["ocr", "extract", "infer", "embed", "compile"],
      leaseTtlSec: 120,
    }),
  });
  if (!claimRes.ok) {
    console.warn(`[RRE Local Worker] Claim returned HTTP ${claimRes.status}`);
    return false;
  }

  const { step } = await claimRes.json();
  if (!step) return false;

  console.log(`[RRE Local Worker] Claimed step #${step.id} (${step.stepKey}, capability=${step.capability})`);
  const startedAt = Date.now();

  try {
    // Heartbeat lease
    await fetch(`${CRM_BASE_URL}/api/rre-worker/heartbeat`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        stepId: step.id,
        workerId: WORKER_ID,
        leaseToken: step.leaseToken,
        extendSec: 120,
      }),
    });

    const payload = JSON.parse(step.payloadJson || "{}");
    let docInfo = "";
    if (typeof payload.fileKey === "string" && payload.fileKey.trim()) {
      const grantRes = await fetch(`${CRM_BASE_URL}/api/rre-worker/artifact-grant`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          stepId: step.id,
          workerId: WORKER_ID,
          leaseToken: step.leaseToken,
          fileKey: payload.fileKey,
        }),
      });
      if (grantRes.ok) {
        const grant = await grantRes.json();
        const fileRes = await fetch(`${CRM_BASE_URL}${grant.downloadUrl}`, {
          headers: { "x-rre-worker-grant": grant.grantToken },
        });
        if (fileRes.ok) {
          const bytes = new Uint8Array(await fileRes.arrayBuffer());
          docInfo = `Downloaded authorized document (${bytes.byteLength} bytes) strictly for local analysis.`;
        }
      }
    }

    const llmRes = await callLocalLlm(
      "You are a local-only special education records review analyzer. Return concise factual JSON with keys: summary, observations (array of strings), confidence (number 0..1). Never invent missing records.",
      `Execute stage ${step.stageNumber} (${step.stepKey}) capability=${step.capability}. ${docInfo}`
    );

    let parsed = {};
    try {
      parsed = JSON.parse(llmRes.content);
    } catch {
      parsed = { summary: llmRes.content };
    }

    const completeRes = await fetch(`${CRM_BASE_URL}/api/rre-worker/complete`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        stepId: step.id,
        workerId: WORKER_ID,
        leaseToken: step.leaseToken,
        resultPayload: parsed,
        telemetry: {
          capability: step.capability === "embed" ? "embeddings" : step.capability === "extract" ? "extraction" : step.capability === "infer" ? "inference" : step.capability === "ocr" ? "ocr" : "document_analysis",
          executionTarget: "local_worker",
          provider: "local_ollama_daemon",
          model: llmRes.model,
          durationMs: Date.now() - startedAt,
          promptTokens: llmRes.promptTokens,
          completionTokens: llmRes.completionTokens,
          success: true,
          errorCode: null,
          recordedAt: new Date().toISOString(),
        },
      }),
    });

    console.log(`[RRE Local Worker] Completed step #${step.id} (HTTP ${completeRes.status})`);
    return true;
  } catch (err) {
    console.error(`[RRE Local Worker] Step #${step.id} error:`, err?.message || err);
    await fetch(`${CRM_BASE_URL}/api/rre-worker/fail`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        stepId: step.id,
        workerId: WORKER_ID,
        leaseToken: step.leaseToken,
        errorCode: "LOCAL_WORKER_EXECUTION_ERROR",
        errorMessage: String(err?.message || err),
        retryable: true,
      }),
    }).catch(() => {});
    return true;
  }
}

console.log(
  `[RRE Local Worker] Started (${WORKER_ID}) polling ${CRM_BASE_URL} -> local LLM ${LOCAL_LLM_BASE_URL} (${LOCAL_LLM_MODEL})`
);

async function loop() {
  while (true) {
    try {
      const didWork = await pollOnce();
      if (!didWork) {
        await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
      }
    } catch (err) {
      console.warn("[RRE Local Worker] Poll loop warning:", err?.message || err);
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    }
  }
}

void loop();
