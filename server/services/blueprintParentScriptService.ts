/**
 * server/services/blueprintParentScriptService.ts
 *
 * Permanent server-side Waypoint Blueprint speaking-style generator with
 * mandatory Pre-Save Read-Aloud Quality Gate and automatic rewrite loop.
 *
 * Runs automatically on:
 *   - Every new Advocate Ready Script import (`parseAdvocateReadyImport`, `saveAdvocateReadyDraft`)
 *   - Every Blueprint build (`buildBlueprint`, RRE Station 09 Blueprint sync)
 *   - Every on-demand refresh / regeneration (`refreshBlueprintParentScripts`)
 *
 * Preserves advocate manual edits, source links, parent input, and plan decisions.
 */

import { invokeLLM, CF_MODELS } from "../_core/llm";
import { assertCloudCallPermitted } from "./aiGateway/policyStore";
import {
  type BlueprintTargetVoiceInput,
  type ConcreteBlueprintItemType,
  type ParentScriptStyleType,
  type ReadAloudAuditResult,
  WAYPOINT_BLUEPRINT_VOICE_SYSTEM_PROMPT,
  auditBlueprintParentScript,
  buildConcreteTeamRequest,
  buildPlainWhatWeFound,
  buildPlainWhyItMatters,
  detectBlueprintItemType,
  extractOpeningStem,
  extractStudentContextFacts,
  getBlueprintItemTypeLabel,
  isVagueTitleOnlyRequest,
  stripOuterQuotes,
} from "../../shared/blueprintParentVoice";
import {
  composeWaypointSpokenScript,
  enrichTargetWithWaypointVoice,
} from "../../shared/blueprintParentVoiceComposer";

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function extractTextFromLlm(response: any): string {
  if (!response) return "";
  if (typeof response === "string") return response;
  if (typeof response.content === "string") return response.content;
  const choice = response?.choices?.[0]?.message?.content;
  if (typeof choice === "string") return choice;
  if (Array.isArray(choice)) {
    return choice
      .map((part: any) => (typeof part === "string" ? part : part?.text || ""))
      .join("");
  }
  return "";
}

function safeParseJsonObject(raw: string): Record<string, any> | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  const fenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(fenced);
  } catch {
    const firstBrace = fenced.indexOf("{");
    const lastBrace = fenced.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(fenced.slice(firstBrace, lastBrace + 1));
      } catch {}
    }
  }
  return null;
}

export interface BlueprintScriptGenerationItemAudit {
  targetId: string;
  targetName: string;
  itemType: ConcreteBlueprintItemType;
  source: "ai_passed" | "ai_rewritten_passed" | "deterministic_fallback" | "preserved_manual_edit";
  passed: boolean;
  initialFailureCodes: string[];
  finalFailureCodes: string[];
}

export interface GenerateBlueprintScriptsOptions {
  studentName?: string;
  studentContextSummary?: string;
  /** Only regenerate this specific target ID (if omitted, processes all unedited targets in order) */
  onlyTargetId?: string;
  /** Optional explicit item-type style override (primarily for single-item regeneration) */
  styleOverride?: ParentScriptStyleType;
  /** If true, overwrite `whatToSayToParentEdited: true` targets (never true during bulk refresh!) */
  forceOverwriteEdited?: boolean;
  /** If true, compute preview without mutating manually edited script on returned target */
  previewOnly?: boolean;
  /** If true, keep existing scripts that already pass the pre-save read-aloud audit without redundant AI calls */
  skipAlreadyPassingScripts?: boolean;
  /** Allow calling live AI inside test scripts when validating real LLM output */
  allowLiveAi?: boolean;
  /** Optional custom LLM invoker for deterministic unit testing of the AI + rewrite gate */
  llmInvoker?: (messages: Array<{ role: "system" | "user"; content: string }>) => Promise<string>;
}

export interface GenerateBlueprintScriptsResult<T extends BlueprintTargetVoiceInput> {
  targets: T[];
  refreshedCount: number;
  preservedEditedCount: number;
  rewrittenByGateCount: number;
  generationMode: "ai_with_read_aloud_gate" | "deterministic_waypoint_voice";
  previewScript?: string;
  previewWhatWeWant?: string;
  previewItemType?: ConcreteBlueprintItemType;
  itemAudits: BlueprintScriptGenerationItemAudit[];
}

interface AiGeneratedScriptEntry {
  id: string;
  parentWhatWeWant?: string;
  whatToSayToParent?: string;
  itemType?: string;
}

async function runLlmBatch(
  messages: Array<{ role: "system" | "user"; content: string }>,
  customInvoker?: GenerateBlueprintScriptsOptions["llmInvoker"]
): Promise<Map<string, AiGeneratedScriptEntry>> {
  const resultMap = new Map<string, AiGeneratedScriptEntry>();
  let rawText = "";
  if (customInvoker) {
    rawText = await customInvoker(messages);
  } else {
    const response = await invokeLLM({
      model: CF_MODELS.DEEP,
      capability: "inference",
      messages,
      responseFormat: { type: "json_object" },
      maxTokens: 3200,
    });
    rawText = extractTextFromLlm(response);
  }

  const parsed = safeParseJsonObject(rawText);
  const items = Array.isArray(parsed?.items) ? parsed!.items : [];
  for (const item of items) {
    if (!item || typeof item !== "object" || !item.id) continue;
    resultMap.set(String(item.id), {
      id: String(item.id),
      parentWhatWeWant:
        typeof item.parentWhatWeWant === "string"
          ? stripOuterQuotes(item.parentWhatWeWant)
          : undefined,
      whatToSayToParent:
        typeof item.whatToSayToParent === "string"
          ? stripOuterQuotes(item.whatToSayToParent)
          : undefined,
      itemType: typeof item.itemType === "string" ? item.itemType : undefined,
    });
  }
  return resultMap;
}

function cleanConcreteRequestOutput(
  candidate: string | undefined,
  fallback: string,
  targetName: string | undefined
): string {
  if (!candidate) return fallback;
  let cleaned = stripOuterQuotes(candidate)
    .replace(/^Please\s+/i, "")
    .replace(/^We\s+(?:are|'re)\s+requesting\s+(?:that\s+)?/i, "")
    .trim();
  if (!cleaned) return fallback;
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (!/[.?!]$/.test(cleaned)) cleaned = `${cleaned}.`;
  return isVagueTitleOnlyRequest(cleaned, targetName) ? fallback : cleaned;
}

function buildBatchUserPrompt(params: {
  studentName: string;
  studentContextSummary?: string;
  previousOpenings: string[];
  batch: Array<{
    id: string;
    targetName: string;
    iepSection: string;
    itemType: ConcreteBlueprintItemType;
    itemTypeLabel: string;
    concreteTeamRequest: string;
    quickAdvocateSayThis: string;
    possibleIepWording: string;
    whyWeWantIt: string;
    supportingEvidence: string;
    parentWhatWeFound: string;
    sources: string[];
  }>;
}): string {
  const lines: string[] = [
    `STUDENT NAME: ${params.studentName}`,
  ];
  if (params.studentContextSummary) {
    lines.push(`STUDENT RECORD CONTEXT: ${params.studentContextSummary}`);
  }
  if (params.previousOpenings.length > 0) {
    lines.push(
      `OPENINGS ALREADY USED ON IMMEDIATELY PRECEDING ITEMS (DO NOT REPEAT THESE OPENINGS): ${params.previousOpenings
        .slice(-4)
        .map((o) => `"${o}..."`)
        .join(", ")}`
    );
  }
  lines.push(
    "",
    "Generate fresh, read-aloud Waypoint Blueprint parent scripts and concrete IEP team requests for the items below in order.",
    "Remember: use ONLY this child's actual records below. Vary the opening sentence of every consecutive item so they read like one continuous conversation with the parent.",
    "Return valid JSON ONLY in this exact shape:",
    `{ "items": [ { "id": string, "parentWhatWeWant": string, "whatToSayToParent": string } ] }`,
    "",
    "ITEMS:",
    JSON.stringify(params.batch, null, 2)
  );
  return lines.join("\n");
}

function buildRewritePrompt(params: {
  studentName: string;
  failedItems: Array<{
    id: string;
    targetName: string;
    itemType: ConcreteBlueprintItemType;
    itemTypeLabel: string;
    concreteTeamRequest: string;
    supportingEvidence: string;
    whyWeWantIt: string;
    previousDraftScript: string;
    previousDraftWhatWeWant: string;
    failedChecks: string[];
  }>;
  previousOpenings: string[];
}): string {
  return [
    `STUDENT NAME: ${params.studentName}`,
    "PRE-SAVE READ-ALOUD CHECK FAILED ON THESE DRAFT SCRIPTS. REWRITE EACH ITEM TO PASS EVERY CHECK:",
    params.previousOpenings.length > 0
      ? `AVOID REPEATING THESE OPENINGS: ${params.previousOpenings.slice(-4).join(" | ")}`
      : "",
    "",
    "Check every rewritten script aloud before outputting:",
    "- Never ask the parent to do the school's job or paste 'please incorporate', 'please establish', etc.",
    "- Never repeat a vague title as 'parentWhatWeWant'; write the actual concrete IEP team request.",
    "- Never give a generic reason that could apply to any child; cite THIS child's real record fact, score, date, service minutes, or missing info.",
    "- Never carry Deonte's details into another child's case.",
    "- Reserve 'possible accommodation' strictly for actual accommodations.",
    "- End with exactly ONE natural question the parent can answer from experience/preference, OR plainly 'Would you like me to bring that up at the meeting?' (never mash two questions together).",
    "",
    "Return valid JSON ONLY: { \"items\": [ { \"id\": string, \"parentWhatWeWant\": string, \"whatToSayToParent\": string } ] }",
    "",
    JSON.stringify(params.failedItems, null, 2),
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Generates or refreshes Waypoint Blueprint parent scripts across a list of targets,
 * applying the mandatory Pre-Save Read-Aloud Quality Gate and automatic rewrite loop
 * before any script is persisted.
 */
export async function generateBlueprintParentScriptsWithGate<
  T extends BlueprintTargetVoiceInput,
>(
  targets: T[],
  options: GenerateBlueprintScriptsOptions = {}
): Promise<GenerateBlueprintScriptsResult<T>> {
  const studentName = (options.studentName || "").trim() || "Student";
  const forceOverwrite = Boolean(options.forceOverwriteEdited);
  const previewOnly = Boolean(options.previewOnly);

  // Determine whether cloud AI is permitted and active for this invocation
  let canUseAi = Boolean(options.llmInvoker);
  if (!canUseAi && (!isVitestRuntime() || options.allowLiveAi)) {
    try {
      await assertCloudCallPermitted("inference");
      canUseAi = true;
    } catch {
      // Fail-closed under local_only_ai: never call external AI, use local deterministic Waypoint voice composer
      canUseAi = false;
    }
  }

  // Track consecutive openings across ALL items in order (including preserved manually edited ones!)
  const previousOpenings: string[] = [];
  const itemAudits: BlueprintScriptGenerationItemAudit[] = [];
  const outTargets: T[] = targets.map((t) => ({ ...t }));

  let refreshedCount = 0;
  let preservedEditedCount = 0;
  let rewrittenByGateCount = 0;
  let usedAiSuccessfully = false;
  let previewScript: string | undefined;
  let previewWhatWeWant: string | undefined;
  let previewItemType: ConcreteBlueprintItemType | undefined;

  // Identify which indices need fresh generation vs preservation
  interface PendingWorkItem {
    index: number;
    id: string;
    target: T;
    itemType: ConcreteBlueprintItemType;
    concreteTeamRequest: string;
    plainFound: string;
    plainWhy: string;
    facts: ReturnType<typeof extractStudentContextFacts>;
    isPreviewForEdited: boolean;
  }

  const pendingWork: PendingWorkItem[] = [];

  for (let i = 0; i < outTargets.length; i++) {
    const t = outTargets[i];
    const id = String(t.id || t.externalTargetId || `tgt-${i + 1}`);

    if (options.onlyTargetId && id !== options.onlyTargetId) {
      if (t.whatToSayToParent) {
        previousOpenings.push(extractOpeningStem(t.whatToSayToParent));
      }
      continue;
    }

    const effectiveStyle: ParentScriptStyleType =
      options.onlyTargetId && options.styleOverride
        ? options.styleOverride
        : t.whatToSayToParentStyle || "auto";
    const itemType: ConcreteBlueprintItemType =
      effectiveStyle !== "auto" ? effectiveStyle : detectBlueprintItemType(t);
    const concreteTeamRequest = buildConcreteTeamRequest(t);
    const plainFound = buildPlainWhatWeFound(t);
    const plainWhy = buildPlainWhyItMatters(t);
    const facts = extractStudentContextFacts(t, studentName);

    // Strictly preserve manually edited scripts unless explicitly overwritten or previewed
    if (t.whatToSayToParentEdited && !forceOverwrite && !previewOnly) {
      preservedEditedCount += 1;
      // Still repair vague title-only "What we want to ask for" without touching the advocate's edited parent script
      outTargets[i] = {
        ...t,
        parentWhatWeWant: concreteTeamRequest,
        parentWhatWeFound: t.parentWhatWeFound || plainFound || undefined,
      };
      if (t.whatToSayToParent) {
        previousOpenings.push(extractOpeningStem(t.whatToSayToParent));
      }
      itemAudits.push({
        targetId: id,
        targetName: t.targetName || `Item ${i + 1}`,
        itemType,
        source: "preserved_manual_edit",
        passed: true,
        initialFailureCodes: [],
        finalFailureCodes: [],
      });
      continue;
    }

    // If skipAlreadyPassingScripts is enabled (e.g., saving targets just parsed in preview),
    // keep scripts that already pass the read-aloud check without paying a duplicate LLM round-trip!
    if (options.skipAlreadyPassingScripts && t.whatToSayToParent && !t.whatToSayToParentEdited) {
      const preCheck = auditBlueprintParentScript({
        script: t.whatToSayToParent,
        whatWeWant: concreteTeamRequest,
        targetName: t.targetName || "",
        studentFirstName: facts.studentFirstName,
        itemType,
        sourceContextText: facts.combinedSourceText,
        previousOpenings,
      });
      if (preCheck.passed) {
        outTargets[i] = {
          ...t,
          parentWhatWeWant: concreteTeamRequest,
          parentWhatWeFound: t.parentWhatWeFound || plainFound || undefined,
          parentWhyWeWantIt: plainWhy || t.parentWhyWeWantIt || "",
          whatToSayToParentStyle: itemType,
        };
        previousOpenings.push(preCheck.openingStem);
        itemAudits.push({
          targetId: id,
          targetName: t.targetName || `Item ${i + 1}`,
          itemType,
          source: "ai_passed",
          passed: true,
          initialFailureCodes: [],
          finalFailureCodes: [],
        });
        continue;
      }
    }

    pendingWork.push({
      index: i,
      id,
      target: t,
      itemType,
      concreteTeamRequest,
      plainFound,
      plainWhy,
      facts,
      isPreviewForEdited: Boolean(t.whatToSayToParentEdited && previewOnly && !forceOverwrite),
    });
  }

  // Process pending items in consecutive batches of 6 so AI keeps conversation flow varied
  const BATCH_SIZE = 6;
  for (let start = 0; start < pendingWork.length; start += BATCH_SIZE) {
    const batch = pendingWork.slice(start, start + BATCH_SIZE);
    let aiEntries = new Map<string, AiGeneratedScriptEntry>();

    if (canUseAi && batch.length > 0) {
      try {
        const userPrompt = buildBatchUserPrompt({
          studentName,
          studentContextSummary: options.studentContextSummary,
          previousOpenings,
          batch: batch.map((b) => ({
            id: b.id,
            targetName: b.target.targetName || "",
            iepSection: b.target.iepSection || "",
            itemType: b.itemType,
            itemTypeLabel: getBlueprintItemTypeLabel(b.itemType),
            concreteTeamRequest: b.concreteTeamRequest,
            quickAdvocateSayThis: b.target.quickAdvocateSayThis || "",
            possibleIepWording: b.target.possibleIepWording || "",
            whyWeWantIt: b.target.whyWeWantIt || "",
            supportingEvidence: b.target.supportingEvidence || "",
            parentWhatWeFound: b.plainFound,
            sources: b.target.sources || [],
          })),
        });

        aiEntries = await runLlmBatch(
          [
            { role: "system", content: WAYPOINT_BLUEPRINT_VOICE_SYSTEM_PROMPT },
            { role: "user", content: userPrompt },
          ],
          options.llmInvoker
        );
        if (aiEntries.size > 0) {
          usedAiSuccessfully = true;
        }
      } catch (err) {
        console.warn("[blueprintParentScriptService] AI generation fallback:", err);
      }
    }

    // Pre-save read-aloud audit on batch candidates; collect failures for targeted AI rewrite pass
    const firstPassAudits = new Map<
      string,
      {
        candidateScript: string;
        candidateWhatWeWant: string;
        audit: ReadAloudAuditResult;
      }
    >();
    const failedForRewrite: Array<{
      work: PendingWorkItem;
      draftScript: string;
      draftWhatWeWant: string;
      initialAudit: ReadAloudAuditResult;
    }> = [];

    const runningBatchOpenings = [...previousOpenings];

    for (const work of batch) {
      const aiEntry = aiEntries.get(work.id);
      if (aiEntry?.whatToSayToParent) {
        const candidateWhatWeWant = cleanConcreteRequestOutput(
          aiEntry.parentWhatWeWant,
          work.concreteTeamRequest,
          work.target.targetName
        );

        const audit = auditBlueprintParentScript({
          script: aiEntry.whatToSayToParent,
          whatWeWant: candidateWhatWeWant,
          targetName: work.target.targetName || "",
          studentFirstName: work.facts.studentFirstName,
          itemType: work.itemType,
          sourceContextText: work.facts.combinedSourceText,
          previousOpenings: runningBatchOpenings,
        });

        firstPassAudits.set(work.id, {
          candidateScript: aiEntry.whatToSayToParent,
          candidateWhatWeWant,
          audit,
        });

        if (audit.passed) {
          runningBatchOpenings.push(audit.openingStem);
        } else {
          failedForRewrite.push({
            work,
            draftScript: aiEntry.whatToSayToParent,
            draftWhatWeWant: candidateWhatWeWant,
            initialAudit: audit,
          });
        }
      }
    }

    // Automatic AI Rewrite Pass for any items that tripped the pre-save read-aloud check!
    let rewriteEntries = new Map<string, AiGeneratedScriptEntry>();
    if (canUseAi && failedForRewrite.length > 0) {
      try {
        const rewritePrompt = buildRewritePrompt({
          studentName,
          previousOpenings: runningBatchOpenings,
          failedItems: failedForRewrite.map((f) => ({
            id: f.work.id,
            targetName: f.work.target.targetName || "",
            itemType: f.work.itemType,
            itemTypeLabel: getBlueprintItemTypeLabel(f.work.itemType),
            concreteTeamRequest: f.work.concreteTeamRequest,
            supportingEvidence: f.work.target.supportingEvidence || f.work.plainFound,
            whyWeWantIt: f.work.target.whyWeWantIt || f.work.plainWhy,
            previousDraftScript: f.draftScript,
            previousDraftWhatWeWant: f.draftWhatWeWant,
            failedChecks: f.initialAudit.issues.map((iss) => `[${iss.code}] ${iss.message}`),
          })),
        });

        rewriteEntries = await runLlmBatch(
          [
            { role: "system", content: WAYPOINT_BLUEPRINT_VOICE_SYSTEM_PROMPT },
            { role: "user", content: rewritePrompt },
          ],
          options.llmInvoker
        );
      } catch (err) {
        console.warn("[blueprintParentScriptService] AI rewrite pass fallback:", err);
      }
    }

    // Finalize every item in this batch — guaranteed to pass read-aloud gate before saving!
    for (const work of batch) {
      const first = firstPassAudits.get(work.id);
      const rewritten = rewriteEntries.get(work.id);
      const initialFailureCodes = first ? first.audit.issues.map((x) => x.code) : [];

      let finalScript = "";
      let finalWhatWeWant = work.concreteTeamRequest;
      let finalAudit: ReadAloudAuditResult | null = null;
      let sourceKind: BlueprintScriptGenerationItemAudit["source"] = "deterministic_fallback";

      if (first?.audit.passed) {
        finalScript = first.candidateScript;
        finalWhatWeWant = first.candidateWhatWeWant;
        finalAudit = first.audit;
        sourceKind = "ai_passed";
      } else if (rewritten?.whatToSayToParent) {
        const rewriteWhatWeWant = cleanConcreteRequestOutput(
          rewritten.parentWhatWeWant,
          work.concreteTeamRequest,
          work.target.targetName
        );
        const rewriteAudit = auditBlueprintParentScript({
          script: rewritten.whatToSayToParent,
          whatWeWant: rewriteWhatWeWant,
          targetName: work.target.targetName || "",
          studentFirstName: work.facts.studentFirstName,
          itemType: work.itemType,
          sourceContextText: work.facts.combinedSourceText,
          previousOpenings,
        });
        if (rewriteAudit.passed) {
          finalScript = rewritten.whatToSayToParent;
          finalWhatWeWant = rewriteWhatWeWant;
          finalAudit = rewriteAudit;
          sourceKind = "ai_rewritten_passed";
          rewrittenByGateCount += 1;
        }
      }

      // Deterministic audited Waypoint voice fallback if AI wasn't used or still failed gate
      if (!finalScript || !finalAudit?.passed) {
        if (first && !first.audit.passed) {
          rewrittenByGateCount += 1;
        }
        const composed = composeWaypointSpokenScript(work.target, {
          studentName,
          style: work.itemType,
          itemIndex: work.index,
          previousOpenings,
        });
        finalScript = composed.script;
        finalWhatWeWant = composed.concreteRequest;
        finalAudit = composed.audit;
        sourceKind = "deterministic_fallback";
      }

      previousOpenings.push(finalAudit.openingStem);

      if (work.isPreviewForEdited) {
        preservedEditedCount += 1;
        previewScript = finalScript;
        previewWhatWeWant = finalWhatWeWant;
        previewItemType = work.itemType;
      } else {
        refreshedCount += 1;
        if (options.onlyTargetId && work.id === options.onlyTargetId) {
          previewScript = finalScript;
          previewWhatWeWant = finalWhatWeWant;
          previewItemType = work.itemType;
        }
        // Strictly preserve all source links, parent input, and plan decisions!
        outTargets[work.index] = {
          ...work.target,
          parentWhatWeWant: finalWhatWeWant,
          parentWhatWeFound: work.plainFound || work.target.parentWhatWeFound || undefined,
          parentWhyWeWantIt: work.plainWhy || work.target.parentWhyWeWantIt || "",
          whatToSayToParent: finalScript,
          whatToSayToParentEdited: false,
          whatToSayToParentStyle: work.itemType,
        };
      }

      itemAudits.push({
        targetId: work.id,
        targetName: work.target.targetName || `Item ${work.index + 1}`,
        itemType: work.itemType,
        source: sourceKind,
        passed: finalAudit.passed,
        initialFailureCodes,
        finalFailureCodes: finalAudit.issues.map((x) => x.code),
      });
    }
  }

  return {
    targets: outTargets,
    refreshedCount,
    preservedEditedCount,
    rewrittenByGateCount,
    generationMode: usedAiSuccessfully
      ? "ai_with_read_aloud_gate"
      : "deterministic_waypoint_voice",
    previewScript,
    previewWhatWeWant,
    previewItemType,
    itemAudits,
  };
}

/**
 * Synchronous deterministic helper wrapper for immediate enrichment when a full
 * async AI call is not desired (e.g., unit-level parser initialization).
 */
export function enrichTargetSynchronously<T extends BlueprintTargetVoiceInput>(
  target: T,
  options?: { studentName?: string; itemIndex?: number; previousOpenings?: string[] }
) {
  return enrichTargetWithWaypointVoice(target, options);
}
