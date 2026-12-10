/**
 * Shared Records Review Engine Pipeline — Stations 05 through 09
 *
 * 05. IEP Inspection Engine (12 IEP sections, SMART Goal analysis, Historical IEP Comparator)
 * 06. Alignment Circuit Board (Needs x 5 IDEA pillars, confirmed gaps vs clarifications, evidence citations)
 * 07. Findings Dispatch Station (Consolidation, deduplication, permanent Finding IDs, IDEA citations & routing)
 * 08. Quality Assurance Inspection Press (8 QA domains, unsupported/exception detection, human-only approval gate)
 * 09. Records Review Dispatch Terminal (Complete Blueprint Call + parent-friendly packages, pending Case Compass drafts, human-approved release & read-only lock)
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  appendRreAuditLog,
  finalizeAndLockRreReview,
  getRreReviewById,
  listRreQaExceptions,
  recordRreQaException,
  updateRreReviewWithOptimisticLock,
  upsertRreStageArtifact,
} from "../../db/rreReviews";
import {
  generateParentFriendlyConcernsStatement,
  type LivingParentConcernRecord,
} from "../../db/parentConcernsRegistry";
import {
  ensureConcernThreadForLivingConcern,
  formatParentSafeFourPartConcern,
  listConcernThreadsForStudent,
  markConcernPublishedSnapshot,
  recordConcernInvestigationOutcome,
  type ConcernThreadRecord,
} from "../../db/concernTracking";
import {
  investigateConcernAgainstStudentRecords,
  type ConcernEvidenceStatus,
  type ConcernRecordInvestigation,
} from "./concernQuestionBank";
import { createCaseCompassDraft } from "../../db/compass";
import { getContactById } from "../../db/contacts";
import {
  createWorkspace,
  getWorkspaceByStudentId,
  updateWorkspace,
} from "../../db/meetingWorkspace";
import { queryCloudflareD1, getLocalDbClient } from "../../_core/d1Client";
import { enrichTargetsSequentiallyWithWaypointVoice } from "../../../shared/blueprintParentVoiceComposer";
import { invokeStructuredWithSchema } from "../aiGateway/gateway";
import { findCitationInDocs } from "./stations01to04";
import type {
  RreNormalizedSourceDoc,
  RrePipelineExecutionOptions,
  RreStation1IntakeOutput,
} from "./types";

// ─── Deliverable & Parent-Safe Blueprint Store (D1/SQLite + Vitest memory) ───

export interface RreDeliverableRecord {
  id: number;
  reviewId: number;
  studentContactId: number;
  deliverableKey:
    | "comprehensive_records_review"
    | "parent_friendly_summary"
    | "student_intelligence_update"
    | "parent_concerns_statement"
    | "advocacy_recommendations"
    | "evidence_vault_index"
    | "outstanding_information_requests"
    | "blueprint_call_package";
  audience: "internal_advocate" | "parent_safe";
  approvalState: "internal_draft" | "approved_published";
  title: string;
  contentJson: string;
  createdByActor: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const memDeliverables = new Map<string, RreDeliverableRecord>();
let nextMemDeliverableId = 1;

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function useMemoryStore(): boolean {
  return isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__;
}

export function resetRreDeliverablesForTests(): void {
  memDeliverables.clear();
  nextMemDeliverableId = 1;
}

async function execDeliverableSql(sql: string, params: unknown[] = []): Promise<any[]> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const stmt = cfDb.prepare(sql).bind(...params);
    if (/^\s*select/i.test(sql)) {
      const res = await stmt.all();
      return Array.isArray(res?.results) ? res.results : [];
    }
    await stmt.run();
    return [];
  }
  const localClient = await getLocalDbClient();
  if (localClient) {
    const res = await localClient.execute({ sql, args: params as any[] });
    return (res.rows as any[]) || [];
  }
  return await queryCloudflareD1(sql, params);
}

async function persistRreDeliverable(params: {
  reviewId: number;
  studentContactId: number;
  deliverableKey: RreDeliverableRecord["deliverableKey"];
  audience: RreDeliverableRecord["audience"];
  approvalState: RreDeliverableRecord["approvalState"];
  title: string;
  content: unknown;
  createdByActor: string;
}): Promise<RreDeliverableRecord> {
  const nowIso = new Date().toISOString();
  const contentJson = JSON.stringify(params.content);
  const publishedAt = params.approvalState === "approved_published" ? nowIso : null;
  const key = `${params.reviewId}:${params.deliverableKey}`;

  if (useMemoryStore()) {
    const existing = memDeliverables.get(key);
    const rec: RreDeliverableRecord = {
      id: existing?.id ?? nextMemDeliverableId++,
      reviewId: params.reviewId,
      studentContactId: params.studentContactId,
      deliverableKey: params.deliverableKey,
      audience: params.audience,
      approvalState: params.approvalState,
      title: params.title,
      contentJson,
      createdByActor: params.createdByActor,
      publishedAt: publishedAt ?? existing?.publishedAt ?? null,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    memDeliverables.set(key, rec);
    return { ...rec };
  }

  await execDeliverableSql(
    `CREATE TABLE IF NOT EXISTS rre_package_deliverables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      review_id INTEGER NOT NULL,
      student_contact_id INTEGER NOT NULL,
      deliverable_key TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'internal_advocate',
      approval_state TEXT NOT NULL DEFAULT 'internal_draft',
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      file_key TEXT,
      file_url TEXT,
      created_by_actor TEXT NOT NULL,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`
  );
  await execDeliverableSql(
    `DELETE FROM rre_package_deliverables WHERE review_id = ? AND deliverable_key = ?`,
    [params.reviewId, params.deliverableKey]
  );
  await execDeliverableSql(
    `INSERT INTO rre_package_deliverables (
      review_id, student_contact_id, deliverable_key, audience, approval_state,
      title, content_json, created_by_actor, published_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.reviewId,
      params.studentContactId,
      params.deliverableKey,
      params.audience,
      params.approvalState,
      params.title,
      contentJson,
      params.createdByActor,
      publishedAt,
      nowIso,
      nowIso,
    ]
  );

  return {
    id: 0,
    reviewId: params.reviewId,
    studentContactId: params.studentContactId,
    deliverableKey: params.deliverableKey,
    audience: params.audience,
    approvalState: params.approvalState,
    title: params.title,
    contentJson,
    createdByActor: params.createdByActor,
    publishedAt,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function listRreDeliverablesForReview(
  reviewId: number,
  options?: { audience?: "parent_safe" | "internal_advocate"; publishedOnly?: boolean }
): Promise<RreDeliverableRecord[]> {
  if (useMemoryStore()) {
    return Array.from(memDeliverables.values())
      .filter((d) => {
        if (d.reviewId !== reviewId) return false;
        if (options?.audience && d.audience !== options.audience) return false;
        if (options?.publishedOnly && d.approvalState !== "approved_published") return false;
        return true;
      })
      .map((d) => ({ ...d }));
  }

  const clauses = ["review_id = ?"];
  const args: unknown[] = [reviewId];
  if (options?.audience) {
    clauses.push("audience = ?");
    args.push(options.audience);
  }
  if (options?.publishedOnly) {
    clauses.push("approval_state = 'approved_published'");
  }
  try {
    const rows = await execDeliverableSql(
      `SELECT * FROM rre_package_deliverables WHERE ${clauses.join(" AND ")} ORDER BY id ASC`,
      args
    );
    return rows.map((r: any) => ({
      id: Number(r.id),
      reviewId: Number(r.review_id),
      studentContactId: Number(r.student_contact_id),
      deliverableKey: r.deliverable_key as RreDeliverableRecord["deliverableKey"],
      audience: r.audience as RreDeliverableRecord["audience"],
      approvalState: r.approval_state as RreDeliverableRecord["approvalState"],
      title: String(r.title),
      contentJson: String(r.content_json || "{}"),
      createdByActor: String(r.created_by_actor || "system"),
      publishedAt: r.published_at ? String(r.published_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  } catch {
    return [];
  }
}

/**
 * Returns ONLY strictly sanitized, human-approved parent-facing deliverables for a student.
 * Guarantees internal automation status, AI provider info, verification metadata, private notes,
 * and unapproved internal drafts are NEVER exposed to parents!
 */
export async function getPublishedParentSafeBlueprintSummary(studentContactId: number): Promise<{
  available: boolean;
  publishedAt: string | null;
  studentName: string;
  discussionTopics: Array<{ title: string; summary: string }>;
  proposedRecommendations: Array<{ topic: string; recommendation: string }>;
  concernGuides: Array<{
    concernCode: string;
    yourWords: string;
    yourClarification: string | null;
    whatWeChecked: string;
    whatWeFoundOrStillNeed: string;
    whatYouWantToAsk: string;
    decisionLabel: "Confirmed for Request" | "Deferred" | "For Discussion";
    sourceCitations: string[];
  }>;
  parentConcernsStatement: string | null;
} | null> {
  let latestPublished: RreDeliverableRecord | null = null;
  let latestPcs: RreDeliverableRecord | null = null;

  if (useMemoryStore()) {
    const studentPubs = Array.from(memDeliverables.values())
      .filter(
        (d) =>
          d.studentContactId === studentContactId &&
          d.audience === "parent_safe" &&
          d.approvalState === "approved_published"
      )
      .sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
    latestPublished =
      studentPubs.find((d) => d.deliverableKey === "parent_friendly_summary") ?? null;
    latestPcs =
      studentPubs.find((d) => d.deliverableKey === "parent_concerns_statement") ?? null;
  } else {
    try {
      const rows = await execDeliverableSql(
        `SELECT * FROM rre_package_deliverables
         WHERE student_contact_id = ? AND audience = 'parent_safe' AND approval_state = 'approved_published'
         ORDER BY published_at DESC, id DESC LIMIT 10`,
        [studentContactId]
      );
      const mapped = rows.map((r: any) => ({
        id: Number(r.id),
        reviewId: Number(r.review_id),
        studentContactId: Number(r.student_contact_id),
        deliverableKey: r.deliverable_key as RreDeliverableRecord["deliverableKey"],
        audience: r.audience as RreDeliverableRecord["audience"],
        approvalState: r.approval_state as RreDeliverableRecord["approvalState"],
        title: String(r.title),
        contentJson: String(r.content_json || "{}"),
        createdByActor: String(r.created_by_actor || "system"),
        publishedAt: r.published_at ? String(r.published_at) : null,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      }));
      latestPublished =
        mapped.find((d) => d.deliverableKey === "parent_friendly_summary") ?? null;
      latestPcs =
        mapped.find((d) => d.deliverableKey === "parent_concerns_statement") ?? null;
    } catch {
      return null;
    }
  }

  if (!latestPublished) return null;

  let parsed: any = {};
  try {
    parsed = JSON.parse(latestPublished.contentJson);
  } catch {}
  let pcsText: string | null = null;
  if (latestPcs) {
    try {
      const p = JSON.parse(latestPcs.contentJson);
      pcsText = typeof p === "string" ? p : String(p.statement || "");
    } catch {}
  }

  return {
    available: true,
    publishedAt: latestPublished.publishedAt,
    studentName: String(parsed.studentName || `Student #${studentContactId}`),
    discussionTopics: Array.isArray(parsed.discussionTopics)
      ? parsed.discussionTopics.map((t: any) => ({
          title: String(t.title || ""),
          summary: String(t.summary || ""),
        }))
      : [],
    proposedRecommendations: Array.isArray(parsed.proposedRecommendations)
      ? parsed.proposedRecommendations.map((r: any) => ({
          topic: String(r.topic || ""),
          recommendation: String(r.recommendation || ""),
        }))
      : [],
    concernGuides: Array.isArray(parsed.concernGuides)
      ? parsed.concernGuides.map((g: any) => ({
          concernCode: String(g.concernCode || ""),
          yourWords: String(g.yourWords || ""),
          yourClarification: g.yourClarification ? String(g.yourClarification) : null,
          whatWeChecked: String(g.whatWeChecked || ""),
          whatWeFoundOrStillNeed: String(g.whatWeFoundOrStillNeed || ""),
          whatYouWantToAsk: String(g.whatYouWantToAsk || ""),
          decisionLabel:
            g.decisionLabel === "Confirmed for Request" || g.decisionLabel === "Deferred"
              ? g.decisionLabel
              : ("For Discussion" as const),
          sourceCitations: Array.isArray(g.sourceCitations)
            ? g.sourceCitations.map(String)
            : [],
        }))
      : [],
    parentConcernsStatement: pcsText,
  };
}

// ─── STATION 05: IEP INSPECTION ENGINE ───

function evaluateSmartGoalText(goalText: string, index: number) {
  const s = goalText.trim();
  const hasSpecificSkill = /\b(read|fluency|comprehension|writ|paragraph|math|problem|speech|articulation|social|self-regulation|task|decode|infer|accura)\w*/i.test(s);
  const hasMeasurableMetric = /\b(\d{1,3}%|\d+\s*(?:out of|\/)\s*\d+|\d+\s*wpm|rubric|probe|trials|consecutive)\b/i.test(s);
  const hasBaseline = /\b(from\s+\d|baseline|currently|given\s+[\w\s]+,\s+will\s+increase\s+from)\b/i.test(s);
  const hasRelevantContext = /\b(grade[- ]level|instructional|classroom|passage|prompt|curriculum|setting)\b/i.test(s);
  const hasTimebound = /\b(by\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|\d{1,2}\/\d{1,2})|within\s+\d+\s*(?:weeks|months|days)|annual|end of the iep|36\s*weeks)\b/i.test(s);

  return {
    id: `goal-${index + 1}`,
    title: `Annual Goal ${index + 1}`,
    summary: s.length > 260 ? `${s.slice(0, 257)}...` : s,
    S: hasSpecificSkill ? ("met" as const) : ("review" as const),
    M: hasMeasurableMetric ? ("met" as const) : ("missing" as const),
    A: hasBaseline ? ("met" as const) : ("review" as const),
    R: hasRelevantContext ? ("met" as const) : ("review" as const),
    T: hasTimebound ? ("met" as const) : ("missing" as const),
  };
}

function extractGoalsFromIepText(iepText: string) {
  const goals: ReturnType<typeof evaluateSmartGoalText>[] = [];
  // Normalize wrapped PDF lines by joining single linebreaks unless the next line starts a header/bullet/Goal
  const normalized = iepText
    .replace(/\r\n/g, "\n")
    .replace(/\n(?!\s*(?:\[Page|\d+\.|Annual\s+Goal|Goal\s*#?\d|[A-Z][A-Z0-9 /()&-]{4,}:|\[Note:))/g, " ");

  // First try explicit "Annual Goal N (Domain): ..." blocks
  const explicitGoalRe = /(?:Annual\s+)?Goal\s*#?\d*\s*(?:\([^)]{2,40}\))?\s*[:\-]\s*([^\n]{18,450})/gi;
  let m: RegExpExecArray | null;
  while ((m = explicitGoalRe.exec(normalized)) !== null) {
    const body = m[1].replace(/\s+/g, " ").trim();
    if (!goals.some((g) => g.summary.toLowerCase() === body.toLowerCase())) {
      const labelMatch = /\(([^)]{2,40})\)/.exec(m[0]);
      const evaluated = evaluateSmartGoalText(body, goals.length);
      if (labelMatch) {
        evaluated.title = `Annual Goal ${goals.length + 1} (${labelMatch[1].trim()})`;
      }
      goals.push(evaluated);
    }
    if (goals.length >= 10) break;
  }

  // Fallback for unstructured IEP goal sentences ("Student will improve/increase/demonstrate...")
  if (goals.length === 0) {
    const lines = normalized.split(/\n+/);
    for (const line of lines) {
      const clean = line.replace(/\s+/g, " ").trim();
      if (
        clean.length >= 25 &&
        /\bwill\s+(?:improve|increase|demonstrate|read|write|compose|solve|use|complete|achieve|answer)\b/i.test(clean)
      ) {
        if (!goals.some((g) => g.summary.toLowerCase() === clean.toLowerCase())) {
          goals.push(evaluateSmartGoalText(clean, goals.length));
        }
        if (goals.length >= 10) break;
      }
    }
  }
  return goals;
}

function extractServiceMinutes(text: string, domainPattern: RegExp): number | null {
  // Split strictly on service clause labels so one domain never borrows minutes from an adjacent service line
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/(Special\s+Education\s+Services?|Related\s+Services?|Supplementary\s+Aids|Placement\s*\/|Accommodations|Annual\s+Goal)/gi, "\n$1");
  const lines = normalized.split(/\n+/);
  for (const line of lines) {
    if (!domainPattern.test(line)) continue;
    // Skip lines that are clearly another service type (e.g., Speech line shouldn't match Writing)
    const freqMin = /(\d+)\s*x\s*\/?\s*(?:wk|week).*?(\d+)\s*min/i.exec(line);
    if (freqMin) return Number(freqMin[1]) * Number(freqMin[2]);
    const minFreq = /(\d+)\s*min(?:utes?)?\s*(?:,|per|\/|\s)\s*(\d+)\s*(?:x|times)\s*(?:per|\/)\s*week/i.exec(line);
    if (minFreq) return Number(minFreq[1]) * Number(minFreq[2]);
    const rawMin = /(\d+)\s*min(?:utes?)?\s*(?:per|\/)\s*week/i.exec(line);
    if (rawMin) return Number(rawMin[1]);
  }
  return null;
}

const aiIepObservationSchema = z.object({
  keyWeaknesses: z.array(z.string()).optional(),
  discussionQuestions: z.array(z.string()).optional(),
  sectionNotes: z
    .array(
      z.object({
        sectionId: z.string().optional(),
        summary: z.string().optional(),
        observation: z.string().optional(),
        severity: z.enum(["ok", "warning", "concern"]).optional(),
      })
    )
    .optional(),
});

/**
 * STATION 05: IEP INSPECTION ENGINE
 * Inspects all 12 IEP sections, evaluates SMART goals, and runs historical IEP comparison.
 */
export async function runStation05IepInspection(
  opts: RrePipelineExecutionOptions,
  docs: RreNormalizedSourceDoc[],
  intake: RreStation1IntakeOutput,
  concerns: LivingParentConcernRecord[] = []
) {
  const latestIep = docs.find((d) => d.fileId === intake.latestIepFileId) ?? null;
  const previousIep =
    intake.previousIepFileIds.length > 0
      ? docs.find((d) => d.fileId === intake.previousIepFileIds[0]) ?? null
      : null;

  const iepText = latestIep?.fullText || "";
  const prevText = previousIep?.fullText || "";

  let aiProvider: string | null = null;
  let aiModel: string | null = null;
  let aiInsights: z.infer<typeof aiIepObservationSchema> = {};

  if (opts.enableAiSynthesis && iepText.trim().length > 40) {
    try {
      const aiRes = await invokeStructuredWithSchema({
        capability: "inference",
        schema: aiIepObservationSchema,
        policyOverride: opts.policyOverride,
        localWorkerExecutor: opts.localWorkerExecutor,
        cloudExecutor: opts.cloudExecutor,
        messages: [
          {
            role: "system",
            content:
              'You are a special education IEP analyst. Review the Current IEP and Previous IEP strictly for factual content, weaknesses, missing baselines, service changes, and clarifying questions. NEVER invent facts or assert legal violations without direct evidence in the text. Return strictly valid JSON matching this exact shape: {"keyWeaknesses":["..."],"discussionQuestions":["..."],"sectionNotes":[{"sectionId":"plaafp","summary":"...","observation":"...","severity":"warning"}]}. Valid sectionId values: plaafp, eligibility, goals, progress, accommodations, modifications, aids, services, lre, esy, transition, special.',
          },
          {
            role: "user",
            content: `CURRENT IEP (${latestIep?.fileName || "Current IEP"}):\n${iepText.slice(0, 5500)}${
              prevText
                ? `\n\nPREVIOUS IEP (${previousIep?.fileName || "Previous IEP"}):\n${prevText.slice(0, 2500)}`
                : ""
            }`,
          },
        ],
      });
      aiInsights = aiRes.data;
      aiProvider = aiRes.provider;
      aiModel = aiRes.model;
    } catch (err: any) {
      if (
        err?.code === "LOCAL_WORKER_UNAVAILABLE" ||
        err?.code === "LOCAL_ONLY_FAIL_CLOSED" ||
        err?.code === "AI_POLICY_VIOLATION" ||
        err?.code === "PRECONDITION_FAILED"
      ) {
        throw err;
      }
      console.warn("[RRE Station 05] Optional AI enrichment warning:", err?.message || err);
    }
  }

  const goals = latestIep ? extractGoalsFromIepText(iepText) : [];

  const sectionSpecs: Array<{
    id: string;
    shortTitle: string;
    fullTitle: string;
    iconKey:
      | "plaafp"
      | "eligibility"
      | "goals"
      | "progress"
      | "accommodations"
      | "modifications"
      | "aids"
      | "services"
      | "lre"
      | "esy"
      | "transition"
      | "special";
    pattern: RegExp;
    applicableDefault?: boolean;
  }> = [
    { id: "plaafp", shortTitle: "Present Levels (PLAAFP)", fullTitle: "Present Levels of Academic Achievement and Functional Performance (PLAAFP)", iconKey: "plaafp", pattern: /present\s+levels?|plaafp|academic\s+achievement|functional\s+performance/i },
    { id: "eligibility", shortTitle: "Eligibility", fullTitle: "Eligibility & Disability Impact Statement", iconKey: "eligibility", pattern: /eligibility|primary\s+disability|adverse\s+educational\s+impact/i },
    { id: "goals", shortTitle: `Annual Goals (${goals.length})`, fullTitle: "Measurable Annual Goals", iconKey: "goals", pattern: /annual\s+goals?|measurable\s+goal/i },
    { id: "progress", shortTitle: "Progress Monitoring", fullTitle: "Progress Monitoring & Reporting Schedule", iconKey: "progress", pattern: /progress\s+(?:monitoring|reporting|report)|how\s+progress\s+will\s+be\s+measured/i },
    { id: "accommodations", shortTitle: "Accommodations", fullTitle: "Classroom & Testing Accommodations", iconKey: "accommodations", pattern: /accommodations?|extended\s+time|text-to-speech|read\s+aloud|preferential\s+seating/i },
    { id: "modifications", shortTitle: "Modifications", fullTitle: "Curriculum Modifications", iconKey: "modifications", pattern: /modifications?|modified\s+curriculum/i },
    { id: "aids", shortTitle: "Supplementary Aids", fullTitle: "Supplementary Aids & Supports for School Personnel", iconKey: "aids", pattern: /supplementary\s+aids?|supports?\s+for\s+school\s+personnel|assistive\s+technology/i },
    { id: "services", shortTitle: "Services (SPED & Related)", fullTitle: "Special Education & Related Services Matrix", iconKey: "services", pattern: /special\s+education\s+services?|related\s+services?|minutes\s+per\s+week|service\s+delivery/i },
    { id: "lre", shortTitle: "Placement / LRE", fullTitle: "Least Restrictive Environment (LRE) & Placement", iconKey: "lre", pattern: /placement|least\s+restrictive|lre|general\s+education/i },
    { id: "esy", shortTitle: "ESY", fullTitle: "Extended School Year (ESY) Consideration", iconKey: "esy", pattern: /\besy\b|extended\s+school\s+year|regression|recoupment/i },
    { id: "transition", shortTitle: "Transition Planning", fullTitle: "Secondary Transition Planning", iconKey: "transition", pattern: /transition\s+(?:plan|services|assessment)|post-?secondary/i, applicableDefault: false },
    { id: "special", shortTitle: "Special Factors", fullTitle: "IDEA Special Factors (Behavior, LEP, Blind/Deaf, Communication, AT)", iconKey: "special", pattern: /special\s+factors?|behavior\s+impedes|limited\s+english|assistive\s+technology/i },
  ];

  const sections = sectionSpecs.map((spec) => {
    if (!latestIep) {
      return {
        id: spec.id,
        shortTitle: spec.shortTitle,
        fullTitle: spec.fullTitle,
        iconKey: spec.iconKey,
        status: "concern" as const,
        whatIepSays: "Current IEP document is missing from the student vault — unable to inspect this section.",
        observations: [
          {
            id: `${spec.id}-obs-missing`,
            severity: "concern" as const,
            text: "Upload the complete current IEP to enable grounded section analysis.",
          },
        ],
        determination: null,
        advocateNote: "",
      };
    }

    const citation = findCitationInDocs([latestIep], spec.pattern);
    const observations: Array<{ id: string; severity: "warning" | "concern" | "ok"; text: string }> = [];
    let status: "compliant" | "review" | "concern" | "improved" | "na" = "compliant";

    if (!citation) {
      if (spec.applicableDefault === false) {
        status = "na";
        observations.push({
          id: `${spec.id}-obs-na`,
          severity: "ok",
          text: "No transition section detected (confirm applicability based on student age/state threshold).",
        });
      } else {
        status = spec.id === "plaafp" || spec.id === "goals" || spec.id === "services" ? "concern" : "review";
        observations.push({
          id: `${spec.id}-obs-missing`,
          severity: status === "concern" ? "concern" : "warning",
          text: `${spec.shortTitle} language was not located in ${latestIep.fileName}. Verify whether this section is incomplete or omitted.`,
        });
      }
    } else {
      observations.push({
        id: `${spec.id}-obs-found`,
        severity: "ok",
        text: `Documented on p. ${citation.pageNumber} of ${latestIep.fileName}.`,
      });
      if (spec.id === "goals") {
        const weakGoals = goals.filter((g) => g.M === "missing" || g.T === "missing" || g.A === "review");
        if (goals.length === 0) {
          status = "concern";
          observations.push({
            id: "goals-obs-none",
            severity: "concern",
            text: "No measurable annual goal statements could be extracted from the IEP text.",
          });
        } else if (weakGoals.length > 0) {
          status = "review";
          observations.push({
            id: "goals-obs-smart",
            severity: "warning",
            text: `${weakGoals.length} of ${goals.length} extracted goal(s) need SMART refinement (missing baseline, measurable metric, or timeframe).`,
          });
        }
      } else if (spec.id === "plaafp" && aiInsights.keyWeaknesses?.length) {
        status = "review";
        observations.push({
          id: "plaafp-ai-weakness",
          severity: "warning",
          text: aiInsights.keyWeaknesses[0],
        });
      } else if (spec.id === "esy" && /not\s+(?:eligible|needed)|no\s+esy/i.test(citation.excerpt)) {
        status = "review";
        observations.push({
          id: "esy-obs-data",
          severity: "warning",
          text: "Verify whether regression/recoupment data was reviewed to support the ESY determination.",
        });
      }
    }

    const aiNote = aiInsights.sectionNotes?.find(
      (n) => (n.sectionId || "").toLowerCase() === spec.id.toLowerCase()
    );
    if (aiNote && citation && aiNote.observation) {
      observations.push({
        id: `${spec.id}-ai-obs`,
        severity: aiNote.severity || "warning",
        text: aiNote.observation,
      });
      if (aiNote.severity === "concern" && status === "compliant") {
        status = "concern";
      } else if (aiNote.severity === "warning" && status === "compliant") {
        status = "review";
      }
    }

    return {
      id: spec.id,
      shortTitle: spec.shortTitle,
      fullTitle: spec.fullTitle,
      iconKey: spec.iconKey,
      status,
      whatIepSays: citation
        ? aiNote?.summary
          ? `${aiNote.summary} (${citation.shortLabel})`
          : `${citation.excerpt} (${citation.shortLabel})`
        : `Section not explicitly found in ${latestIep.fileName}.`,
      observations,
      determination: null,
      advocateNote: "",
    };
  });

  // Historical IEP Comparator (Latest IEP vs Previous IEP)
  const keyChanges: Array<{
    id: string;
    category: string;
    description: string;
    direction: "Increased" | "Added" | "Changed" | "Decreased" | "No Change";
  }> = [];

  if (latestIep && previousIep) {
    const domains: Array<{ label: string; pattern: RegExp }> = [
      { label: "Reading Services", pattern: /reading|literacy/i },
      { label: "Speech / Language Services", pattern: /speech|language|slp/i },
      { label: "Occupational Therapy", pattern: /occupational|\bot\b/i },
      { label: "Writing / ELA Services", pattern: /writ|\benglish\b|\bela\b/i },
    ];
    for (const dom of domains) {
      const currMin = extractServiceMinutes(iepText, dom.pattern);
      const prevMin = extractServiceMinutes(prevText, dom.pattern);
      if (currMin !== null && prevMin !== null && currMin !== prevMin) {
        keyChanges.push({
          id: `chg-${dom.label.toLowerCase().replace(/[^a-z]+/g, "-")}`,
          category: "Services",
          description: `${dom.label}: ${prevMin} min/wk → ${currMin} min/wk`,
          direction: currMin > prevMin ? "Increased" : "Decreased",
        });
      }
    }

    const prevGoals = extractGoalsFromIepText(prevText);
    if (prevGoals.length !== goals.length) {
      keyChanges.push({
        id: "chg-goals-count",
        category: "Annual Goals",
        description: `Extracted annual goals changed from ${prevGoals.length} in previous IEP to ${goals.length} in current IEP`,
        direction: goals.length > prevGoals.length ? "Increased" : "Decreased",
      });
    }

    const prevHadWritingGoal = prevGoals.some((g) => /writ|paragraph|compos/i.test(`${g.title} ${g.summary}`));
    const currHasWritingGoal = goals.some((g) => /writ|paragraph|compos/i.test(`${g.title} ${g.summary}`));
    if (prevHadWritingGoal && !currHasWritingGoal) {
      keyChanges.push({
        id: "chg-writing-goal-removed",
        category: "Annual Goals",
        description: "Written Expression annual goal present in previous IEP was removed in current IEP without documented mastery",
        direction: "Decreased",
      });
    }

    const cleanNowNoNegation = iepText.replace(/[^.\n]*(?:not\s+listed|no\s+longer|removed|checked\s+no)[^.\n]*/gi, "");
    const hasTtsNow = /text-to-speech|audio\s*books?/i.test(cleanNowNoNegation);
    const hasTtsPrev = /text-to-speech|audio\s*books?/i.test(prevText);
    if (hasTtsNow && !hasTtsPrev) {
      keyChanges.push({
        id: "chg-accom-tts",
        category: "Accommodations",
        description: "Added text-to-speech / audio access accommodation",
        direction: "Added",
      });
    } else if (!hasTtsNow && hasTtsPrev) {
      keyChanges.push({
        id: "chg-accom-tts-removed",
        category: "Accommodations",
        description: "Audiobook / text-to-speech accommodation present in previous IEP is omitted in current IEP",
        direction: "Decreased",
      });
    }
  } else if (latestIep) {
    keyChanges.push({
      id: "chg-no-prev",
      category: "Historical Comparison",
      description: "No previous IEP in vault for year-over-year comparison — upload prior IEP if available",
      direction: "No Change",
    });
  }

  // Concern-driven IEP inspection: compare each parent concern against planned IEP supports vs documented delivery
  const studentFirstNameS5 = intake.studentFullName.split(/\s+/)[0] || intake.studentFullName;
  const threadsForS5 = await listConcernThreadsForStudent(opts.studentContactId);
  const concernIepChecks = threadsForS5.map((thread) => {
    const inv = investigateConcernAgainstStudentRecords({
      concernId: thread.concernId,
      concernCode: thread.concernCode,
      studentContactId: opts.studentContactId,
      studentFirstName: studentFirstNameS5,
      originalWords: thread.originalWords,
      advocacyQuestion:
        thread.advocacyQuestions[0]?.questionText ||
        thread.proposedBlueprintQuestion ||
        thread.originalWords,
      parentCorrection: thread.parentCorrectionText || null,
      croftyProposal: {
        attributedTo: "crofty_proposal",
        primaryReading: thread.croftyProposedInterpretation,
        alternateReadings: thread.croftyAlternateReadings,
        ambiguityFlag: thread.ambiguityFlag,
        ambiguityQuestion: thread.ambiguityQuestion,
        advocacyQuestions: thread.advocacyQuestions,
        whatEvidenceWouldAnswerIt: thread.whatEvidenceWouldAnswerIt,
        whereToLook: thread.whereToLook,
        questionBankMatches: thread.questionBankMatches,
      },
      docs,
    });
    return {
      concernId: thread.concernId,
      concernCode: thread.concernCode,
      originalWords: thread.originalWords,
      evidenceStatus: inv.evidenceStatus,
      plannedSupportSummary: inv.plannedSupportSummary,
      documentedDeliverySummary: inv.documentedDeliverySummary,
      iepFindings: inv.iepFindings,
    };
  });

  const step5State = {
    currentIepDate: latestIep?.documentDate || latestIep?.uploadedAt || "No Current IEP",
    previousIepDate: previousIep?.documentDate || previousIep?.uploadedAt || "Not on file",
    sections,
    goals,
    keyChanges,
    discussionQuestions: aiInsights.discussionQuestions ?? [],
    concernIepChecks,
    inspectedConcernCount: concerns.length || threadsForS5.length,
    updatedAt: new Date().toISOString(),
  };

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 5,
    stageKey: "iep_inspection",
    actorType: opts.actorType,
    aiPreparedPayload: step5State,
    workingPayload: step5State,
    preparationStatus: latestIep ? "prepared" : "partial_with_exceptions",
    aiProvider,
    aiModel,
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_05_iep_inspected",
    stageNumber: 5,
    summary: latestIep
      ? `Inspected 12 IEP sections, ${goals.length} SMART goal(s), and ${keyChanges.length} historical comparison row(s).`
      : `IEP inspection flagged missing current IEP — no findings fabricated.`,
  });

  return step5State;
}

// ─── STATION 06: ALIGNMENT CIRCUIT BOARD ───

type AlignmentCell = "addressed" | "partial" | "not_addressed" | "na";

export async function runStation06AlignmentCircuit(
  opts: RrePipelineExecutionOptions,
  docs: RreNormalizedSourceDoc[],
  step4State: { evaluations: Array<{ id: string; shortTitle: string; status: string; needs: string; results: Array<{ area: string; standardScore: number | null }> }> },
  step5State: { goals: Array<{ summary: string; M: string; T: string }>; sections: Array<{ id: string; whatIepSays: string; status: string }> },
  concerns: LivingParentConcernRecord[]
) {
  const latestIep = docs.find((d) => d.recordGroup === "current_iep") ?? null;
  const progressDocs = docs.filter((d) => d.recordGroup === "progress_report");
  const evalDocs = docs.filter((d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation");
  const iepText = latestIep?.fullText || "";
  const progressText = progressDocs.map((d) => d.fullText).join("\n");

  const needDomains: Array<{
    id: string;
    label: string;
    iconKey: "reading" | "writing" | "emotional" | "sensory" | "speech" | "general";
    pattern: RegExp;
    servicePattern: RegExp;
    accomPattern: RegExp;
  }> = [
    {
      id: "reading",
      label: "Reading Fluency & Comprehension",
      iconKey: "reading",
      pattern: /read|fluency|comprehension|decoding|dyslexia|phonics/i,
      servicePattern: /reading|literacy|specialized\s+instruction.*read|orton|wilson/i,
      accomPattern: /text-to-speech|read\s+aloud|audio|extended\s+time/i,
    },
    {
      id: "writing",
      label: "Written Expression",
      iconKey: "writing",
      pattern: /writ|written\s+expression|dysgraphia|spelling|composition/i,
      servicePattern: /writing|written\s+expression|ela\s+pull-?out|specialized\s+instruction.*writ/i,
      accomPattern: /speech-to-text|graphic\s+organizer|word\s+bank|typing|scribe|spell\s*check/i,
    },
    {
      id: "emotional",
      label: "Emotional & Behavioral Regulation",
      iconKey: "emotional",
      pattern: /emotional|anxiety|behavior|regulation|social|executive\s+function/i,
      servicePattern: /counseling|social\s+work|behavior\s+support|bip|social\s+skills/i,
      accomPattern: /breaks?|check-?in|quiet\s+space|calm|visual\s+schedule/i,
    },
    {
      id: "sensory",
      label: "Sensory & Fine Motor",
      iconKey: "sensory",
      pattern: /sensory|occupational|\bot\b|fine\s+motor|handwriting|overwhelm/i,
      servicePattern: /occupational\s+therapy|\bot\s+\d|\bot\s+consult/i,
      accomPattern: /headphones|sensory|fidget|seating|movement\s+break/i,
    },
    {
      id: "speech",
      label: "Speech & Language",
      iconKey: "speech",
      pattern: /speech|language|pragmatic|articulation|slp/i,
      servicePattern: /speech(?:\s+and\s+language)?\s+therapy|slp/i,
      accomPattern: /visual\s+cues|wait\s+time|repeat\s+directions|pre-?teach/i,
    },
  ];

  const evalSignalText = step4State.evaluations
    .filter((e) => e.status !== "na")
    .map((e) => `${e.shortTitle} ${e.needs} ${e.results.filter((r) => (r.standardScore ?? 100) < 85).map((r) => r.area).join(" ")}`)
    .join(" ");
  const concernSignalText = concerns.map((c) => `${c.title} ${c.subtitle}`).join(" ");
  // Strip explicit negative statements like "Behavior impedes learning: No" before checking active need signals
  const cleanedIepNeedText = iepText.replace(/[^.\n]*(?:behavior\s+impedes\s+learning\s*[:\-]\s*no|no\s+behavior(?:al)?\s+(?:concerns?|needs?))[^.\n]*/gi, "");
  const allNeedSignals = `${evalSignalText} ${concernSignalText} ${cleanedIepNeedText}`;

  const activeDomains = needDomains.filter((d) => d.pattern.test(allNeedSignals));
  const selectedDomains = activeDomains.length > 0 ? activeDomains : needDomains.slice(0, 2);

  const needs = selectedDomains.map((dom) => {
    const inPlaafp = Boolean(latestIep && dom.pattern.test(iepText));
    const matchingGoals = step5State.goals.filter((g) => dom.pattern.test(g.summary));
    const hasMeasurableGoal = matchingGoals.some((g) => g.M === "met");
    const hasService = Boolean(latestIep && dom.servicePattern.test(iepText));
    const hasAccom = Boolean(latestIep && dom.accomPattern.test(iepText));
    const hasProgressDoc = progressDocs.length > 0 && dom.pattern.test(progressText);
    const showsInadequateProgress =
      hasProgressDoc &&
      /insufficient|below\s+expected|not\s+making|limited\s+progress|regression|no\s+progress/i.test(
        progressText
      );

    const pillars: Record<
      "presentLevels" | "goals" | "services" | "accommodations" | "progressData",
      AlignmentCell
    > = {
      presentLevels: !latestIep ? "not_addressed" : inPlaafp ? "addressed" : "not_addressed",
      goals: !latestIep
        ? "not_addressed"
        : hasMeasurableGoal
        ? "addressed"
        : matchingGoals.length > 0
        ? "partial"
        : "not_addressed",
      services: !latestIep ? "not_addressed" : hasService ? "addressed" : "not_addressed",
      accommodations: !latestIep ? "not_addressed" : hasAccom ? "addressed" : "partial",
      progressData:
        progressDocs.length === 0
          ? "partial"
          : showsInadequateProgress
          ? "not_addressed"
          : hasProgressDoc
          ? "addressed"
          : "partial",
    };

    const iepCite = latestIep ? findCitationInDocs([latestIep], dom.pattern) : null;
    const evalCite = findCitationInDocs(evalDocs, dom.pattern);
    const progCite = findCitationInDocs(progressDocs, dom.pattern);
    const evidenceParts = [
      iepCite ? iepCite.shortLabel : null,
      evalCite ? evalCite.shortLabel : null,
      progCite ? progCite.shortLabel : null,
    ].filter(Boolean);

    const missingPillars = Object.entries(pillars)
      .filter(([, st]) => st === "not_addressed")
      .map(([k]) => k);
    const partialPillars = Object.entries(pillars)
      .filter(([, st]) => st === "partial")
      .map(([k]) => k);

    const isConfirmedGap = missingPillars.length > 0;
    const findingTitle = isConfirmedGap
      ? `${dom.label} — Potential Alignment Gap`
      : partialPillars.length > 0
      ? `${dom.label} — Clarification Needed`
      : `${dom.label} — Aligned in Current Plan`;
    const findingBody = isConfirmedGap
      ? `Documented need in ${dom.label.toLowerCase()} has unsupported alignment across: ${missingPillars.join(", ")}. Confirm whether goals, services, or progress monitoring should be strengthened.`
      : partialPillars.length > 0
      ? `${dom.label} is partially addressed, with clarification needed on: ${partialPillars.join(", ")}.`
      : `Records show alignment across present levels, goals, services, and supports for ${dom.label.toLowerCase()}.`;

    return {
      id: dom.id,
      label: dom.label,
      iconKey: dom.iconKey,
      pillars,
      evalNote: evalCite
        ? `Documented in ${evalCite.shortLabel}`
        : `Referenced in parent/record needs`,
      serviceNote: hasService
        ? `Service language located in current IEP`
        : `No dedicated service minutes clearly identified for ${dom.label.toLowerCase()}`,
      evidenceSummary:
        evidenceParts.length > 0
          ? `Evidence: ${evidenceParts.join(", ")}`
          : "Evidence: Pending complete record upload",
      findingTitle,
      findingBody,
      findingAction: null,
      flaggedForParent: isConfirmedGap,
      flaggedForSchool: isConfirmedGap,
      highlightKeywords: [dom.label.toLowerCase(), dom.id],
    };
  });

  // ── Concern-Driven Alignment Investigation (Station 06) ──
  // Every parent concern is evaluated at the level of its specific question against THIS student's records.
  // Passing grades, completion-only logs, or planned IEP services NEVER falsely mark prompting/delivery questions answered.
  const studentForS6 = await getContactById(opts.studentContactId).catch(() => null);
  const studentFirstNameS6 = studentForS6?.firstName?.trim() || "the student";
  const snapshotHashS6 =
    docs
      .map((d) => `${d.fileId}:${d.documentDate || d.uploadedAt || ""}:${d.status}`)
      .sort()
      .join("|") || "empty";

  const concernAlignments: Array<{
    concernId: number;
    concernCode: string;
    originalWords: string;
    evidenceStatus: ConcernEvidenceStatus;
    whatWeChecked: string;
    whatRecordsShow: string;
    whatRemainsUnknown: string;
    conflictingAccounts: Array<{ side: string; summary: string; locator: string }>;
    smallestUsefulRequest: string;
    proposedBlueprintQuestion: string;
    citations: ConcernRecordInvestigation["citations"];
    reopenedForReview: boolean;
  }> = [];

  for (const c of concerns) {
    if (c.status === "archived") continue;
    const thread = await ensureConcernThreadForLivingConcern({
      concern: c,
      caseId: studentForS6?.caseId ?? null,
      studentFirstName: studentFirstNameS6,
    });
    const activeQuestion =
      thread.parentConfirmedQuestion ||
      thread.advocacyQuestions[0]?.questionText ||
      thread.proposedBlueprintQuestion ||
      thread.originalWords;
    const inv = investigateConcernAgainstStudentRecords({
      concernId: thread.concernId,
      concernCode: thread.concernCode,
      studentContactId: opts.studentContactId,
      studentFirstName: studentFirstNameS6,
      originalWords: thread.originalWords,
      advocacyQuestion: activeQuestion,
      parentCorrection: thread.parentCorrectionText || null,
      croftyProposal: {
        attributedTo: "crofty_proposal",
        primaryReading: thread.croftyProposedInterpretation,
        alternateReadings: thread.croftyAlternateReadings,
        ambiguityFlag: thread.ambiguityFlag,
        ambiguityQuestion: thread.ambiguityQuestion,
        advocacyQuestions: thread.advocacyQuestions,
        whatEvidenceWouldAnswerIt: thread.whatEvidenceWouldAnswerIt,
        whereToLook: thread.whereToLook,
        questionBankMatches: thread.questionBankMatches,
      },
      docs,
    });

    const outcome = await recordConcernInvestigationOutcome({
      studentContactId: opts.studentContactId,
      concernId: thread.concernId,
      reviewId: opts.reviewId,
      snapshotHash: snapshotHashS6,
      actorType: opts.actorType,
      actorName: opts.actorName,
      investigation: inv,
      linkedFindingCodes: thread.linkedFindingCodes,
    });

    concernAlignments.push({
      concernId: thread.concernId,
      concernCode: thread.concernCode,
      originalWords: thread.originalWords,
      evidenceStatus: inv.evidenceStatus,
      whatWeChecked: inv.whatWeChecked,
      whatRecordsShow: inv.whatRecordsShow,
      whatRemainsUnknown: inv.whatRemainsUnknown,
      conflictingAccounts: inv.conflictingAccounts,
      smallestUsefulRequest: inv.smallestUsefulRequest,
      proposedBlueprintQuestion: inv.proposedBlueprintQuestion,
      citations: inv.citations,
      reopenedForReview: outcome.thread.reopenedForReview,
    });

    // Surface concern-specific gaps/partials/conflicts directly on the Alignment Circuit Board
    if (inv.evidenceStatus !== "answered") {
      const progressPillar: AlignmentCell =
        inv.evidenceStatus === "conflicting" || inv.evidenceStatus === "missing_evidence"
          ? "not_addressed"
          : "partial";
      needs.unshift({
        id: `concern-${thread.concernCode.toLowerCase()}`,
        label: `${thread.concernCode}: ${c.title}`,
        iconKey: "general" as const,
        pillars: {
          presentLevels: inv.iepFindings.some((f) => /present\s+levels|plaafp/i.test(f.section))
            ? "partial"
            : "not_addressed",
          goals: inv.iepFindings.some((f) => /goal/i.test(f.section)) ? "partial" : "not_addressed",
          services: inv.iepFindings.some((f) => /service/i.test(f.section))
            ? "partial"
            : "not_addressed",
          accommodations: inv.iepFindings.some((f) => /accommodat/i.test(f.section))
            ? "partial"
            : "not_addressed",
          progressData: progressPillar,
        },
        evalNote:
          inv.evaluationFindings.length > 0
            ? inv.evaluationFindings[0].locator
            : inv.whatWeChecked,
        serviceNote: inv.documentedDeliverySummary,
        evidenceSummary:
          inv.citations.length > 0
            ? `Evidence (${inv.evidenceStatus}): ${inv.citations.map((ci) => ci.locator).join("; ")}`
            : `Evidence (${inv.evidenceStatus}): No classroom record answers this concern yet`,
        findingTitle:
          inv.evidenceStatus === "conflicting"
            ? `${thread.concernCode}: Conflicting Evidence on ${c.title}`
            : inv.evidenceStatus === "partial"
            ? `${thread.concernCode}: Partial Answer — Key Details Unknown`
            : `${thread.concernCode}: Unanswered Parent Concern`,
        findingBody: `${inv.whatRecordsShow} ${inv.whatRemainsUnknown}`.trim(),
        findingAction: null,
        flaggedForParent: true,
        flaggedForSchool: true,
        highlightKeywords: Array.from(new Set([...c.highlightKeywords, thread.concernCode.toLowerCase()])),
      });
    }
  }

  const step6State = {
    needs,
    concernAlignments,
    updatedAt: new Date().toISOString(),
  };

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 6,
    stageKey: "alignment_circuit",
    actorType: opts.actorType,
    aiPreparedPayload: step6State,
    workingPayload: step6State,
    preparationStatus: latestIep ? "prepared" : "partial_with_exceptions",
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_06_alignment_mapped",
    stageNumber: 6,
    summary: `Mapped ${needs.length} documented student need(s) across 5 IDEA alignment pillars.`,
  });

  return step6State;
}

// ─── STATION 07: FINDINGS DISPATCH STATION ───

export interface ConsolidatedFinding {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  category:
    | "procedural"
    | "substantive"
    | "implementation"
    | "evaluation"
    | "improvement"
    | "clarification";
  priority: "urgent" | "high" | "discussion" | "routine" | "deferred";
  issue: string;
  impact: string;
  evidenceText: string;
  ideaRule: string;
  recommendation: string;
  relatedConcerns: string;
  relatedConcernIds?: number[];
  relatedConcernCodes?: string[];
  evidenceStatus?: ConcernEvidenceStatus;
  smallestUsefulRequest?: string;
  proposedBlueprintQuestion?: string;
  conflictingAccounts?: Array<{ side: string; summary: string; locator: string }>;
  citations: Array<{ id: string; label: string; fileId: number | null; pageNumber: number }>;
  dispatchedTo: Array<
    | "blueprint_call"
    | "parent_concerns_statement"
    | "meeting_runner"
    | "follow_up_tasks"
    | "hold_monitor"
  >;
  highlightKeywords: string[];
  dedupKey: string;
}

export async function runStation07FindingsDispatch(
  opts: RrePipelineExecutionOptions,
  docs: RreNormalizedSourceDoc[],
  intake: RreStation1IntakeOutput,
  step4State: { evaluations: Array<{ id: string; shortTitle: string; status: string; needs: string; recommendations: string; linkedFileId?: number | null }> },
  step5State: {
    goals: Array<{ id: string; title: string; summary: string; M: string; T: string }>;
    keyChanges: Array<{ id?: string; category: string; description: string; direction: string }>;
  },
  step6State: {
    needs: Array<{
      id: string;
      label: string;
      pillars: Record<string, AlignmentCell>;
      findingTitle: string;
      findingBody: string;
      evidenceSummary: string;
    }>;
  },
  concerns: LivingParentConcernRecord[]
) {
  const candidates: Array<Omit<ConsolidatedFinding, "id" | "code">> = [];
  const latestIep = docs.find((d) => d.fileId === intake.latestIepFileId) ?? null;
  const matchConcerns = (kw: RegExp) =>
    concerns
      .filter((c) => kw.test(`${c.title} ${c.subtitle}`))
      .map((c) => `${c.concernCode} (${c.title.slice(0, 28)})`)
      .join(", ") || "General student growth priorities";

  // 0. Concern-Driven Findings (Permanent Finding IDs directly linked to Living Parent Concerns & exact citations!)
  const concernThreadsS7 = await listConcernThreadsForStudent(opts.studentContactId);
  for (const thread of concernThreadsS7) {
    if (thread.resolutionStatus === "archived") continue;
    if (thread.evidenceStatus === "answered" && !thread.reopenedForReview) continue;

    const matchingLiving = concerns.find((c) => c.id === thread.concernId);
    const hasParentConfirmed =
      (thread.parentDecisionStatus === "confirmed" ||
        thread.parentDecisionStatus === "corrected_and_confirmed") &&
      thread.parentConfirmedWrittenRequest.trim().length > 0;
    const recommendationText = hasParentConfirmed
      ? thread.parentConfirmedWrittenRequest
      : thread.proposedWrittenRequest || thread.smallestUsefulRequest;

    const findingCitations = thread.evidenceLinks.map((ev, eIdx) => ({
      id: `cite-${thread.concernCode.toLowerCase()}-${eIdx + 1}`,
      label: ev.locator,
      fileId: ev.fileId,
      pageNumber: ev.pageNumber ?? 1,
    }));

    candidates.push({
      title:
        thread.evidenceStatus === "conflicting"
          ? `${thread.concernCode}: Conflicting Evidence — ${matchingLiving?.title || "Parent Concern"}`
          : thread.evidenceStatus === "partial"
          ? `${thread.concernCode}: Partial Record Coverage — ${matchingLiving?.title || "Parent Concern"}`
          : `${thread.concernCode}: Unanswered Parent Concern — ${matchingLiving?.title || "Parent Concern"}`,
      subtitle: thread.whatRemainsUnknown || thread.proposedBlueprintQuestion,
      category:
        thread.evidenceStatus === "conflicting"
          ? "implementation"
          : thread.evidenceStatus === "missing_evidence"
          ? "clarification"
          : "substantive",
      priority:
        thread.evidenceStatus === "conflicting" || matchingLiving?.priority === "High"
          ? "high"
          : "discussion",
      issue: `${thread.whatRecordsShow} ${thread.whatRemainsUnknown}`.trim() || thread.originalWords,
      impact: `Without student-specific data answering the family's question ("${thread.originalWords}"), the IEP team cannot confirm whether the student has independent access or what targeted supports are needed.`,
      evidenceText:
        findingCitations.length > 0
          ? findingCitations.map((c) => c.label).join("; ")
          : thread.whatWeChecked || "No student record directly answers this question yet",
      ideaRule:
        "34 C.F.R. § 300.324(a)(1)(ii) — IEP team must consider the concerns of the parents for enhancing the education of their child",
      recommendation: recommendationText,
      relatedConcerns: `${thread.concernCode} (${thread.originalWords.slice(0, 64)})`,
      relatedConcernIds: [thread.concernId],
      relatedConcernCodes: [thread.concernCode],
      evidenceStatus: thread.evidenceStatus,
      smallestUsefulRequest: thread.smallestUsefulRequest,
      proposedBlueprintQuestion: thread.proposedBlueprintQuestion,
      conflictingAccounts: thread.conflictingAccounts,
      citations: findingCitations,
      dispatchedTo: ["blueprint_call", "parent_concerns_statement", "meeting_runner", "follow_up_tasks"],
      highlightKeywords: [
        thread.concernCode.toLowerCase(),
        ...(matchingLiving?.highlightKeywords ?? []),
      ],
      dedupKey: `concern:${thread.concernCode}`,
    });
  }

  // 1. Missing/Unreadable critical records (Procedural / Clarification)
  for (const m of intake.missingRecords) {
    candidates.push({
      title: m.label,
      subtitle: "Missing source record limits complete analysis",
      category: "clarification",
      priority: m.severity === "unsupported" ? "urgent" : "high",
      issue: m.detail,
      impact: "Without the complete record on file, the team cannot fully verify baselines, service delivery, or compliance.",
      evidenceText: "Vault Intake Audit — record not present in student vault",
      ideaRule: "34 C.F.R. § 300.501(a) — Parent right to inspect and review all education records",
      recommendation: `Submit a written education records request to obtain the ${m.label.replace(" Missing", "")} prior to the IEP meeting.`,
      relatedConcerns: matchConcerns(/record|iep|eval|progress/i),
      citations: [],
      dispatchedTo: ["blueprint_call", "follow_up_tasks"],
      highlightKeywords: ["missing", m.label.toLowerCase()],
      dedupKey: `missing:${m.code}`,
    });
  }

  // 2. Alignment Circuit confirmed gaps (Substantive / Implementation)
  for (const need of step6State.needs) {
    if (need.id.startsWith("concern-")) continue; // Already handled by Section 0 with full structured concern linkage!
    const missingGoal = need.pillars.goals === "not_addressed";
    const missingServices = need.pillars.services === "not_addressed";
    const badProgress = need.pillars.progressData === "not_addressed";
    if (!missingGoal && !missingServices && !badProgress) continue;

    const domainRe = new RegExp(need.id, "i");
    const cite = findCitationInDocs(docs, domainRe);
    const citations = cite
      ? [{ id: `cite-${need.id}`, label: cite.shortLabel, fileId: cite.fileId, pageNumber: cite.pageNumber }]
      : latestIep
      ? [{ id: `cite-iep-${need.id}`, label: `${latestIep.fileName} (p. 1)`, fileId: latestIep.fileId, pageNumber: 1 }]
      : [];

    candidates.push({
      title: badProgress
        ? `${need.label} — Insufficient Progress`
        : missingGoal
        ? `${need.label} — Missing Measurable Goal`
        : `${need.label} — Service Alignment Gap`,
      subtitle: missingGoal
        ? `No measurable annual goal aligned to documented ${need.label.toLowerCase()} need`
        : badProgress
        ? `Progress data indicates below-expected growth in ${need.label.toLowerCase()}`
        : `Services do not clearly align to documented ${need.label.toLowerCase()} need`,
      category: badProgress || missingGoal ? "substantive" : "implementation",
      priority: badProgress || (missingGoal && missingServices) ? "urgent" : "high",
      issue: need.findingBody,
      impact: `Unaddressed or under-supported ${need.label.toLowerCase()} needs impede meaningful educational progress and access to grade-level curriculum.`,
      evidenceText: need.evidenceSummary,
      ideaRule: "34 C.F.R. § 300.320(a)(2) — IEP must contain measurable annual goals designed to meet needs resulting from the disability",
      recommendation: missingGoal
        ? `Propose a measurable annual goal and targeted specialized instruction addressing ${need.label.toLowerCase()} with clear baseline data.`
        : `Request a review of intervention intensity, service minutes, and progress monitoring frequency for ${need.label.toLowerCase()}.`,
      relatedConcerns: matchConcerns(domainRe),
      citations,
      dispatchedTo: ["blueprint_call", "parent_concerns_statement", "meeting_runner"],
      highlightKeywords: [need.id, need.label.toLowerCase()],
      dedupKey: `align:${need.id}`,
    });
  }

  // 3. Evaluation Observatory gaps (Evaluation Concern)
  for (const ev of step4State.evaluations) {
    if (ev.status !== "gap" && ev.status !== "consider") continue;
    const domainRe = new RegExp(ev.id.replace("_", "|"), "i");
    const evalCite = findCitationInDocs(docs, domainRe);
    const gapCitations = ev.linkedFileId
      ? [{ id: `cite-ev-${ev.id}`, label: `${ev.shortTitle} (p. 1)`, fileId: ev.linkedFileId, pageNumber: 1 }]
      : evalCite
      ? [{ id: `cite-ev-gap-${ev.id}`, label: evalCite.shortLabel, fileId: evalCite.fileId, pageNumber: evalCite.pageNumber }]
      : [];
    candidates.push({
      title:
        ev.status === "gap"
          ? `${ev.shortTitle} Evaluation Gap`
          : `${ev.shortTitle} Reevaluation Review`,
      subtitle:
        ev.status === "gap"
          ? `Area of concern without current ${ev.shortTitle.toLowerCase()} evaluation`
          : `Existing ${ev.shortTitle.toLowerCase()} evaluation may require updated triennial data`,
      category: "evaluation",
      priority: ev.status === "gap" ? "high" : "discussion",
      issue: ev.needs || `Verify whether a formal ${ev.shortTitle} evaluation is needed.`,
      impact: "Without comprehensive evaluation data in all areas of suspected disability, the IEP team lacks objective baselines for planning services.",
      evidenceText: evalCite
        ? `${evalCite.shortLabel} (${evalCite.fileName})`
        : ev.linkedFileId
        ? `Evaluation Vault Record #${ev.linkedFileId}`
        : "Evaluation Observatory Coverage Audit",
      ideaRule: "34 C.F.R. § 300.304(c)(4) — Child must be assessed in all areas related to the suspected disability",
      recommendation: ev.recommendations || `Discuss requesting a written ${ev.shortTitle} evaluation or IEE.`,
      relatedConcerns: matchConcerns(domainRe),
      citations: gapCitations,
      dispatchedTo: ["blueprint_call", "meeting_runner", "follow_up_tasks"],
      highlightKeywords: [ev.shortTitle.toLowerCase()],
      dedupKey: `eval:${ev.id}`,
    });
  }

  // 4. Historical IEP reductions (Services, Discontinued Goals, Removed Accommodations)
  const prevIepDoc =
    intake.previousIepFileIds.length > 0
      ? docs.find((d) => d.fileId === intake.previousIepFileIds[0]) ?? null
      : null;
  const hasSpecificGoalDrop = step5State.keyChanges.some((c) => c.id === "chg-writing-goal-removed");
  for (const chg of step5State.keyChanges) {
    if (chg.direction !== "Decreased") continue;
    if (chg.id === "chg-goals-count" && hasSpecificGoalDrop) continue;
    const isGoalDrop = chg.category === "Annual Goals";
    const isAccomDrop = chg.category === "Accommodations";
    const searchRe = isGoalDrop
      ? /No\s+Written\s+Expression|Annual\s+Goal\s+3\s*\(Written|MEASURABLE\s+ANNUAL\s+GOALS/i
      : isAccomDrop
      ? /text-to-speech|audio\s*book|ACCOMMODATIONS/i
      : /Speech\s+and\s+Language\s+Therapy|RELATED\s+SERVICES|SERVICES\s+DELIVERY/i;
    const currCite = latestIep ? findCitationInDocs([latestIep], searchRe) : null;
    const prevCite = prevIepDoc ? findCitationInDocs([prevIepDoc], searchRe) : null;
    const chgId = chg.id || chg.description.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32);
    const changeCitations = [
      ...(currCite ? [{ id: `cite-curr-${chgId}`, label: currCite.shortLabel, fileId: currCite.fileId, pageNumber: currCite.pageNumber }] : []),
      ...(prevCite ? [{ id: `cite-prev-${chgId}`, label: prevCite.shortLabel, fileId: prevCite.fileId, pageNumber: prevCite.pageNumber }] : []),
    ];
    const evidenceParts = [currCite?.shortLabel, prevCite?.shortLabel].filter(Boolean);
    candidates.push({
      title: isGoalDrop
        ? "Discontinued Annual Goal Without Documented Mastery"
        : isAccomDrop
        ? "Removed Classroom Accommodation Support"
        : "Reduced Service Intensity",
      subtitle: chg.description,
      category: isGoalDrop ? "substantive" : "implementation",
      priority: isGoalDrop ? "urgent" : "high",
      issue: `Comparison between previous IEP and current IEP indicates a reduction/omission: ${chg.description}.`,
      impact: "Reducing services, goals, or accommodations without supporting mastery data or Prior Written Notice can impede educational progress.",
      evidenceText:
        evidenceParts.length > 0
          ? evidenceParts.join(", ")
          : `Historical IEP Comparison (${intake.latestIepFileName || "Current IEP"})`,
      ideaRule: "34 C.F.R. § 300.503 — Prior Written Notice required when proposing to change educational services, goals, or placement",
      recommendation:
        "Request the objective mastery data and Prior Written Notice supporting this reduction, and propose restoration if needs remain.",
      relatedConcerns: matchConcerns(/service|minute|speech|reading|writ|accomm|audio|assistive/i),
      citations: changeCitations,
      dispatchedTo: ["blueprint_call", "meeting_runner"],
      highlightKeywords: ["services", "reduced", chg.category.toLowerCase()],
      dedupKey: `service_reduced:${chgId}`,
    });
  }

  // 5. Non-SMART Goals (Educational Improvement)
  const weakGoals = step5State.goals.filter((g) => g.M === "missing" || g.T === "missing");
  if (weakGoals.length > 0) {
    const goalCite = latestIep
      ? findCitationInDocs([latestIep], /MEASURABLE\s+ANNUAL\s+GOALS|Annual\s+Goal/i)
      : null;
    candidates.push({
      title: "Goal Measurability & SMART Refinement",
      subtitle: `${weakGoals.length} annual goal(s) missing measurable criteria or target dates`,
      category: "improvement",
      priority: "routine",
      issue: `${weakGoals.length} extracted IEP goal(s) lack clear baseline percentages, objective mastery criteria, or target dates.`,
      impact: "Vague goals prevent parents and staff from objectively tracking whether the student is making meaningful progress.",
      evidenceText: goalCite
        ? `${goalCite.shortLabel} (${goalCite.fileName})`
        : latestIep
        ? `Current IEP (${latestIep.fileName})`
        : "IEP Goal Analysis",
      ideaRule: "34 C.F.R. § 300.320(a)(2)(i) — Measurable annual academic and functional goals",
      recommendation: "Propose revised SMART goal wording specifying baseline, measurable target, method of measurement, and completion date.",
      relatedConcerns: matchConcerns(/goal|progress|measur/i),
      citations: goalCite
        ? [{ id: "cite-smart-goals", label: goalCite.shortLabel, fileId: goalCite.fileId, pageNumber: goalCite.pageNumber }]
        : latestIep
        ? [{ id: "cite-smart-goals", label: `${latestIep.fileName} (p. 2)`, fileId: latestIep.fileId, pageNumber: 2 }]
        : [],
      dispatchedTo: ["blueprint_call", "meeting_runner"],
      highlightKeywords: ["goal", "measurable"],
      dedupKey: "smart:goals",
    });
  }

  // Deduplicate by dedupKey and assign permanent sequential Finding IDs (`F-001`, `F-002`, ...)
  const dedupedMap = new Map<string, Omit<ConsolidatedFinding, "id" | "code">>();
  for (const c of candidates) {
    if (!dedupedMap.has(c.dedupKey)) {
      dedupedMap.set(c.dedupKey, c);
    }
  }

  let findings: ConsolidatedFinding[] = Array.from(dedupedMap.values()).map((c, idx) => {
    const code = `F-${String(idx + 1).padStart(3, "0")}`;
    return {
      ...c,
      id: `finding-${opts.reviewId}-${idx + 1}`,
      code,
    };
  });

  let aiProvider: string | null = null;
  let aiModel: string | null = null;
  if (opts.enableAiSynthesis && findings.length > 0) {
    const aiFindingsRefineSchema = z.object({
      refined: z
        .array(
          z.object({
            code: z.string(),
            issue: z.string().optional(),
            impact: z.string().optional(),
            recommendation: z.string().optional(),
          })
        )
        .optional(),
    });
    try {
      const aiRes = await invokeStructuredWithSchema({
        capability: "document_analysis",
        schema: aiFindingsRefineSchema,
        policyOverride: opts.policyOverride,
        localWorkerExecutor: opts.localWorkerExecutor,
        cloudExecutor: opts.cloudExecutor,
        messages: [
          {
            role: "system",
            content:
              'Refine these special education Records Review findings so each issue, educational impact, and proposed recommendation is student-specific, grounded strictly in the provided evidence excerpts and student name, and free of generic boilerplate. NEVER invent scores, dates, or citations not present in the input. Return strictly valid JSON matching: {"refined":[{"code":"F-001","issue":"...","impact":"...","recommendation":"..."}]}.',
          },
          {
            role: "user",
            content: JSON.stringify({
              studentName: intake.studentFullName,
              concerns: concerns.map((c) => `${c.concernCode}: ${c.title} — ${c.subtitle}`),
              findings: findings.map((f) => ({
                code: f.code,
                title: f.title,
                evidenceText: f.evidenceText,
                issue: f.issue,
                impact: f.impact,
                recommendation: f.recommendation,
              })),
              sourceExcerpts: docs.slice(0, 4).map((d) => ({
                fileName: d.fileName,
                excerpt: d.fullText.slice(0, 1400),
              })),
            }),
          },
        ],
      });
      aiProvider = aiRes.provider;
      aiModel = aiRes.model;
      const byCode = new Map((aiRes.data.refined ?? []).map((r) => [r.code, r]));
      findings = findings.map((f) => {
        const r = byCode.get(f.code);
        if (!r) return f;
        return {
          ...f,
          issue: r.issue?.trim() || f.issue,
          impact: r.impact?.trim() || f.impact,
          recommendation: r.recommendation?.trim() || f.recommendation,
        };
      });
    } catch (err: any) {
      if (
        err?.code === "LOCAL_WORKER_UNAVAILABLE" ||
        err?.code === "LOCAL_ONLY_FAIL_CLOSED" ||
        err?.code === "AI_POLICY_VIOLATION" ||
        err?.code === "PRECONDITION_FAILED"
      ) {
        throw err;
      }
      console.warn("[RRE Station 07] Optional AI finding refinement warning:", err?.message || err);
    }
  }

  // Link assigned permanent Finding IDs back onto each ConcernThread so traceability is bidirectional
  for (const f of findings) {
    for (const cid of f.relatedConcernIds ?? []) {
      const th = concernThreadsS7.find((t) => t.concernId === cid);
      if (!th) continue;
      if (!th.linkedFindingCodes.includes(f.code)) {
        await recordConcernInvestigationOutcome({
          studentContactId: opts.studentContactId,
          concernId: cid,
          reviewId: opts.reviewId,
          snapshotHash: th.lastAnalyzedSnapshotHash || intake.sourceSnapshotHash,
          actorType: opts.actorType,
          actorName: opts.actorName,
          investigation: {
            concernId: th.concernId,
            concernCode: th.concernCode,
            evidenceStatus: th.evidenceStatus,
            whatWeChecked: th.whatWeChecked,
            plannedSupportSummary: th.plannedVsDelivered.plannedSupportSummary || "",
            documentedDeliverySummary: th.plannedVsDelivered.documentedDeliverySummary || "",
            whatRecordsShow: th.whatRecordsShow,
            whatRemainsUnknown: th.whatRemainsUnknown,
            conflictingAccounts: th.conflictingAccounts,
            smallestUsefulRequest: th.smallestUsefulRequest,
            proposedBlueprintQuestion: th.proposedBlueprintQuestion,
            proposedWrittenRequest: th.proposedWrittenRequest,
            citations: th.evidenceLinks.map((e) => ({
              fileId: e.fileId,
              fileName: e.fileName,
              documentVersion: e.documentVersion,
              pageNumber: e.pageNumber,
              sectionLabel: e.sectionLabel,
              locator: e.locator,
              recordGroup: e.recordGroup,
              perspective: e.perspective,
              excerpt: e.excerpt,
            })),
            evaluationFindings: th.plannedVsDelivered.evaluationFindings || [],
            iepFindings: th.plannedVsDelivered.iepFindings || [],
            analyzedDocumentIds: th.analyzedDocIds,
          },
          linkedFindingCodes: [f.code],
        });
      }
    }
  }

  const step7State = {
    findings,
    updatedAt: new Date().toISOString(),
  };

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 7,
    stageKey: "findings_dispatch",
    actorType: opts.actorType,
    aiPreparedPayload: step7State,
    workingPayload: step7State,
    preparationStatus: "prepared",
    aiProvider,
    aiModel,
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_07_findings_consolidated",
    stageNumber: 7,
    summary: `Consolidated & deduplicated ${findings.length} finding(s) with permanent Finding IDs (${findings.filter((f) => f.priority === "urgent").length} urgent, ${findings.filter((f) => f.priority === "high").length} high).`,
  });

  return step7State;
}

// ─── STATION 08: QUALITY ASSURANCE INSPECTION PRESS ───

export async function runStation08QualityAssurance(
  opts: RrePipelineExecutionOptions,
  intake: RreStation1IntakeOutput,
  step7State: { findings: ConsolidatedFinding[] },
  concerns: LivingParentConcernRecord[]
) {
  const review = await getRreReviewById(opts.reviewId);
  const existingDbExceptions = await listRreQaExceptions(opts.reviewId);

  // Check for findings missing explicit document citations
  for (const f of step7State.findings) {
    if (f.citations.length === 0 && f.category !== "clarification" && f.category !== "evaluation") {
      const code = `EX-NOCITE-${f.code}`;
      if (!existingDbExceptions.some((e) => e.exceptionCode === code)) {
        await recordRreQaException({
          reviewId: opts.reviewId,
          exceptionCode: code,
          ruleKey: "missing_citation",
          severity: "clarify",
          message: `${f.code} (${f.title}) requires direct page citation verification before final sign-off.`,
        });
      }
    }
  }

  // Flag missing Prior Written Notice when service/goal reductions are identified without any PWN on file
  const hasReductionFinding = step7State.findings.some(
    (f) =>
      f.dedupKey.startsWith("service_reduced:") ||
      /reduced\s+service|discontinued\s+annual\s+goal|removed\s+classroom/i.test(f.title)
  );
  if (hasReductionFinding && intake.pwnFileIds.length === 0) {
    const code = "EX-PWN-MISSING";
    if (!existingDbExceptions.some((e) => e.exceptionCode === code)) {
      await recordRreQaException({
        reviewId: opts.reviewId,
        exceptionCode: code,
        ruleKey: "missing_prior_written_notice",
        severity: "clarify",
        message:
          "Service, goal, or accommodation reductions were identified without a Prior Written Notice (34 C.F.R. § 300.503) in the vault. Confirm with parent whether PWN was provided.",
      });
    }
  }

  // Flag newly uploaded documents received after initial snapshot
  if (intake.newDocumentsDetected.length > 0) {
    const code = `EX-NEW-DOCS-${intake.newDocumentsDetected.length}`;
    if (!existingDbExceptions.some((e) => e.exceptionCode === code)) {
      await recordRreQaException({
        reviewId: opts.reviewId,
        exceptionCode: code,
        ruleKey: "new_records_received",
        severity: "clarify",
        message: `${intake.newDocumentsDetected.length} new record(s) uploaded (${intake.newDocumentsDetected.map((d) => d.fileName).join(", ")}). Choose Incorporate or Complete with Limitation.`,
      });
    }
  }

  // Station 08 Concern Coverage, Citation Scope, Reopening & Dispositions Audit
  const concernThreadsS8 = await listConcernThreadsForStudent(opts.studentContactId);
  const validStudentFileIds = new Set(intake.documents.map((d) => d.fileId));
  let unaddressedConcernCount = 0;
  let reopenedConcernCount = 0;
  let conflictingConcernCount = 0;

  for (const th of concernThreadsS8) {
    if (th.resolutionStatus === "archived") continue;

    // Verify all citations belong strictly to THIS student's vault
    const outOfScopeCitation = th.evidenceLinks.find(
      (e) => e.fileId !== null && validStudentFileIds.size > 0 && !validStudentFileIds.has(e.fileId)
    );
    if (outOfScopeCitation) {
      const code = `EX-CONCERN-SCOPE-${th.concernCode}`;
      if (!existingDbExceptions.some((e) => e.exceptionCode === code)) {
        await recordRreQaException({
          reviewId: opts.reviewId,
          exceptionCode: code,
          ruleKey: "unverified_citation",
          severity: "unsupported",
          message: `${th.concernCode} cites file #${outOfScopeCitation.fileId} which is not in this student's current intake snapshot.`,
        });
      }
    }

    if (th.reopenedForReview) {
      reopenedConcernCount++;
      const code = `EX-CONCERN-REOPENED-${th.concernCode}`;
      if (!existingDbExceptions.some((e) => e.exceptionCode === code)) {
        await recordRreQaException({
          reviewId: opts.reviewId,
          exceptionCode: code,
          ruleKey: "stale_record",
          severity: "clarify",
          message: `${th.concernCode} reopened for review: ${th.reopenedReason}`,
        });
      }
    }

    if (th.evidenceStatus === "conflicting") {
      conflictingConcernCount++;
      const code = `EX-CONCERN-CONFLICT-${th.concernCode}`;
      if (!existingDbExceptions.some((e) => e.exceptionCode === code)) {
        await recordRreQaException({
          reviewId: opts.reviewId,
          exceptionCode: code,
          ruleKey: "unaddressed_concern",
          severity: "clarify",
          message: `${th.concernCode} has conflicting evidence across records/accounts (${th.conflictingAccounts.map((a) => a.locator).join(" vs ")}). Review both sides with parent at Blueprint.`,
        });
      }
    }

    const hasAnswerOrOpenQuestionOrDisposition =
      th.evidenceStatus === "answered" ||
      Boolean(th.proposedBlueprintQuestion.trim()) ||
      Boolean(th.smallestUsefulRequest.trim()) ||
      th.parentDecisionStatus === "deferred" ||
      th.parentDecisionStatus === "declined" ||
      th.resolutionStatus === "resolved";

    if (!hasAnswerOrOpenQuestionOrDisposition) {
      unaddressedConcernCount++;
      const code = `EX-CONCERN-UNADDRESSED-${th.concernCode}`;
      if (!existingDbExceptions.some((e) => e.exceptionCode === code)) {
        await recordRreQaException({
          reviewId: opts.reviewId,
          exceptionCode: code,
          ruleKey: "unaddressed_concern",
          severity: "unsupported",
          message: `${th.concernCode} has neither a grounded answer, an open Blueprint question, nor an explicit disposition.`,
        });
      }
    }
  }

  const allExceptions = await listRreQaExceptions(opts.reviewId);
  const hasUnsupported = allExceptions.some(
    (e) => e.status === "open" && e.severity === "unsupported"
  );
  const hasClarify = allExceptions.some(
    (e) => e.status === "open" && e.severity === "clarify"
  );

  const inspections = [
    {
      id: "completeness",
      label: "Completeness",
      iconKey: "completeness" as const,
      status:
        intake.missingRecords.some((m) => m.severity === "unsupported")
          ? ("unsupported" as const)
          : intake.missingRecords.length > 0
          ? ("clarify" as const)
          : ("verified" as const),
    },
    {
      id: "accuracy",
      label: "Accuracy",
      iconKey: "accuracy" as const,
      status: intake.unreadableRecords.length > 0 ? ("unsupported" as const) : ("clarify" as const),
    },
    {
      id: "consistency",
      label: "Consistency",
      iconKey: "consistency" as const,
      status: step7State.findings.length > 0 ? ("verified" as const) : ("clarify" as const),
    },
    {
      id: "legal",
      label: "Legal References",
      iconKey: "legal" as const,
      status: "clarify" as const, // Human advocate confirms legal applicability
    },
    {
      id: "concerns",
      label: "Parent Concerns",
      iconKey: "concerns" as const,
      status:
        unaddressedConcernCount > 0
          ? ("unsupported" as const)
          : concerns.length === 0 || reopenedConcernCount > 0 || conflictingConcernCount > 0
          ? ("clarify" as const)
          : ("verified" as const),
    },
    {
      id: "recommendations",
      label: "Recommendations",
      iconKey: "recommendations" as const,
      status: step7State.findings.every((f) => f.recommendation.trim().length > 10)
        ? ("verified" as const)
        : ("clarify" as const),
    },
    {
      id: "routing",
      label: "Routing & Actions",
      iconKey: "routing" as const,
      status: step7State.findings.every((f) => f.dispatchedTo.length > 0)
        ? ("verified" as const)
        : ("clarify" as const),
    },
    {
      id: "outstanding",
      label: "Outstanding Items",
      iconKey: "outstanding" as const,
      status: hasUnsupported
        ? ("unsupported" as const)
        : hasClarify
        ? ("clarify" as const)
        : ("verified" as const),
    },
  ];

  // HARD INVARIANT: Automated QA preparation NEVER checks human verification boxes or approves!
  const step8State = {
    reviewId: review?.reviewCode || `RR-${opts.reviewId}`,
    inspections,
    exceptions: allExceptions.map((e) => ({
      id: `qa-ex-${e.id}`,
      code: e.exceptionCode,
      title: e.ruleKey.replace(/_/g, " "),
      note: e.message,
      severity:
        e.status === "resolved"
          ? ("resolved" as const)
          : e.severity === "unsupported"
          ? ("unsupported" as const)
          : ("clarify" as const),
    })),
    checklist: [
      { id: "chk-1", label: "All applicable records reviewed.", checked: false },
      { id: "chk-2", label: "Findings are supported by source documents.", checked: false },
      { id: "chk-3", label: "Conclusions are consistent across sections.", checked: false },
      { id: "chk-4", label: "Legal citations are current and applicable.", checked: false },
      { id: "chk-5", label: "Parent concerns were considered and addressed.", checked: false },
      { id: "chk-6", label: "Recommendations are clear and actionable.", checked: false },
      { id: "chk-7", label: "Findings have been routed to the correct next steps.", checked: false },
      { id: "chk-8", label: "Exceptions resolved or documented with limitations.", checked: false },
    ],
    newRecordsResolution:
      intake.newDocumentsDetected.length > 0
        ? ("pending" as const)
        : ("incorporated" as const),
    approved: false,
    approvedByName: "",
    approvedAt: null,
    concernCoverageSummary: concernThreadsS8.map((t) => ({
      concernId: t.concernId,
      concernCode: t.concernCode,
      originalWords: t.originalWords,
      evidenceStatus: t.evidenceStatus,
      advocateVerificationStatus: t.advocateVerificationStatus,
      parentDecisionStatus: t.parentDecisionStatus,
      resolutionStatus: t.resolutionStatus,
      reopenedForReview: t.reopenedForReview,
      linkedFindingCodes: t.linkedFindingCodes,
      citationCount: t.evidenceLinks.length,
    })),
    updatedAt: new Date().toISOString(),
  };

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 8,
    stageKey: "quality_assurance",
    actorType: opts.actorType,
    aiPreparedPayload: step8State,
    workingPayload: step8State,
    preparationStatus: hasUnsupported ? "partial_with_exceptions" : "prepared",
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_08_qa_prepared",
    stageNumber: 8,
    summary: `QA Press prepared: ${allExceptions.filter((e) => e.status === "open").length} open exception(s) surfaced. Awaiting human advocate verification & approval.`,
  });

  return step8State;
}

// ─── STATION 09: RECORDS REVIEW DISPATCH TERMINAL ───

/** Strips any internal AI/automation/QA operational phrasing from parent-facing text. */
function sanitizeParentFacingSentence(text: string): string {
  return String(text || "")
    .replace(/\b(AI[- ]generated|AI[- ]prepared|LLM|human[- ]verified|automated\s+pipeline|local\s+worker|QA\s+exception)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export interface Station09DispatchInput {
  intake: RreStation1IntakeOutput;
  step2Profile: unknown;
  concerns: LivingParentConcernRecord[];
  step5Iep: { currentIepDate: string; goals: Array<{ title: string; summary: string }> };
  step6Alignment: { needs: Array<{ label: string; pillars: Record<string, AlignmentCell> }> };
  step7Findings: { findings: ConsolidatedFinding[] };
  /** false = Automated internal draft packaging; true = Human-approved release & finalization */
  isFinalRelease: boolean;
  expectedVersion?: number;
  releases?: {
    case_records?: boolean;
    parent_portal?: boolean;
    blueprint_call?: boolean;
    follow_up_tasks?: boolean;
    case_compass?: boolean;
  };
}

/**
 * STATION 09: RECORDS REVIEW DISPATCH TERMINAL
 * - When `isFinalRelease === false` (Automated or Draft Prep): generates ALL internal unapproved drafts
 *   (Comprehensive Review, Parent-Friendly Blueprint Summary draft, Parent Concerns Statement draft,
 *   Blueprint Call package, Meeting Workspace draft, and pending Case Compass draft) WITHOUT auto-publishing
 *   to parents or falsely recording approval!
 * - When `isFinalRelease === true` (Human Advocate Release): enforces prior human Station 08 approval,
 *   executes enabled release chutes, publishes clean parent-safe summary if selected, creates pending
 *   Case Compass draft (never auto-published!), and locks review read-only!
 */
export async function runStation09DispatchTerminal(
  opts: RrePipelineExecutionOptions,
  input: Station09DispatchInput
) {
  const review = await getRreReviewById(opts.reviewId);
  if (!review) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Review cycle not found." });
  }

  if (input.isFinalRelease) {
    if (opts.actorType !== "human_advocate" || !opts.actorUserId) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Final release & publication strictly requires an authenticated human advocate.",
      });
    }
    if (review.approvalStatus !== "approved" || !review.approvedByUserId) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Review must be verified and approved by a human advocate on Station 08 before final release.",
      });
    }
  }

  const student = await getContactById(opts.studentContactId);
  const studentName = input.intake.studentFullName;
  const studentFirstName = studentName.split(/\s+/)[0] || studentName;

  // Hydrate all 4-part concern threads so ALL 8 deliverables & Blueprint share the single living tracker
  const concernThreads: ConcernThreadRecord[] = [];
  const threadsByConcernId = new Map<number, ConcernThreadRecord>();
  for (const c of input.concerns) {
    const th = await ensureConcernThreadForLivingConcern({
      concern: c,
      caseId: student?.caseId ?? input.intake.caseId ?? null,
      studentFirstName,
    });
    concernThreads.push(th);
    threadsByConcernId.set(c.id, th);
  }

  const parentConcernsStatement = generateParentFriendlyConcernsStatement(
    studentName,
    input.concerns,
    threadsByConcernId,
    { requireAdvocateReviewForConfirmed: false }
  );

  // Clean, neutral, 4-part parent-facing concern guides (ZERO internal Crofty/AI/QA metadata!)
  const concernGuides = concernThreads
    .filter((t) => t.resolutionStatus !== "archived")
    .map((t) => formatParentSafeFourPartConcern(t));

  // Clean, neutral, parent-facing Blueprint Call summary (ZERO internal AI/QA/automation labels!)
  const discussionTopics = input.step7Findings.findings
    .filter((f) => f.dispatchedTo.includes("blueprint_call") || f.priority !== "deferred")
    .map((f) => ({
      title: sanitizeParentFacingSentence(f.title),
      summary: sanitizeParentFacingSentence(f.subtitle || f.issue),
    }));

  const proposedRecommendations = input.step7Findings.findings
    .filter((f) => f.recommendation.trim().length > 0)
    .map((f) => ({
      topic: sanitizeParentFacingSentence(f.title),
      recommendation: sanitizeParentFacingSentence(f.recommendation),
      status: "proposed_recommendation" as const,
      citations: f.citations.map((c) => c.label),
    }));

  const agreedDecisions = concernThreads
    .filter(
      (t) =>
        t.parentDecisionStatus === "confirmed" ||
        t.parentDecisionStatus === "corrected_and_confirmed"
    )
    .map((t) => ({
      topic: `${t.concernCode}`,
      decision: sanitizeParentFacingSentence(
        t.parentConfirmedWrittenRequest || t.parentConfirmedQuestion
      ),
    }));

  const parentFriendlySummary = {
    studentName,
    preparedDate: new Date().toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
    overview: `This discussion guide outlines proposed educational priorities, questions, and recommendations for ${studentName} to review together during our Blueprint Call. Items remain proposed recommendations until we discuss and confirm agreed decisions together.`,
    concernGuides,
    discussionTopics,
    proposedRecommendations,
    agreedDecisions,
    nextSteps: [
      "Review these proposed discussion topics together during our Blueprint Call.",
      "Confirm which recommendations become agreed family priorities for the IEP team.",
      "Finalize written requests and questions ahead of the school meeting.",
    ],
  };

  const blueprintCallPackage = {
    reviewId: opts.reviewId,
    reviewCode: review.reviewCode,
    studentContactId: opts.studentContactId,
    studentName,
    packageState: input.isFinalRelease ? "approved_ready" : "internal_draft_unapproved",
    humanVerified: review.approvalStatus === "approved",
    parentFriendlySummary,
    parentConcernsStatement,
    concernThreads: concernThreads.map((t) => ({
      concernId: t.concernId,
      concernCode: t.concernCode,
      originalWords: t.originalWords,
      originalSpeaker: t.originalSpeaker,
      originalAttributionKind: t.originalAttributionKind,
      originalSourceLabel: t.originalSourceLabel,
      croftyProposedInterpretation: t.croftyProposedInterpretation,
      advocateInterpretation: t.advocateInterpretation,
      ambiguityFlag: t.ambiguityFlag,
      ambiguityQuestion: t.ambiguityQuestion,
      evidenceStatus: t.evidenceStatus,
      whatWeChecked: t.whatWeChecked,
      whatRecordsShow: t.whatRecordsShow,
      whatRemainsUnknown: t.whatRemainsUnknown,
      conflictingAccounts: t.conflictingAccounts,
      smallestUsefulRequest: t.smallestUsefulRequest,
      proposedBlueprintQuestion: t.proposedBlueprintQuestion,
      proposedWrittenRequest: t.proposedWrittenRequest,
      advocateVerificationStatus: t.advocateVerificationStatus,
      parentDecisionStatus: t.parentDecisionStatus,
      parentCorrectionText: t.parentCorrectionText,
      parentConfirmedQuestion: t.parentConfirmedQuestion,
      parentConfirmedWrittenRequest: t.parentConfirmedWrittenRequest,
      resolutionStatus: t.resolutionStatus,
      reopenedForReview: t.reopenedForReview,
      reopenedReason: t.reopenedReason,
      linkedFindingCodes: t.linkedFindingCodes,
      linkedMeetingTargetId: t.linkedMeetingTargetId,
      citations: t.evidenceLinks.map((e) => e.locator),
    })),
    advocateTalkingPoints: input.step7Findings.findings.map((f) => ({
      code: f.code,
      title: f.title,
      priority: f.priority,
      issue: f.issue,
      ideaRule: f.ideaRule,
      recommendation: f.recommendation,
      evidenceText: f.evidenceText,
      relatedConcernCodes: f.relatedConcernCodes ?? [],
    })),
    missingRecordsToRequest: input.intake.missingRecords,
    concernInformationRequests: concernThreads
      .filter((t) => t.evidenceStatus !== "answered" && t.resolutionStatus !== "archived")
      .map((t) => ({
        concernCode: t.concernCode,
        evidenceStatus: t.evidenceStatus,
        smallestUsefulRequest: t.smallestUsefulRequest,
        writtenRequest:
          t.parentConfirmedWrittenRequest || t.proposedWrittenRequest,
      })),
    unreadableDocuments: input.intake.unreadableRecords,
    preparedAt: new Date().toISOString(),
  };

  const releases = {
    case_records: input.releases?.case_records ?? true,
    parent_portal: input.isFinalRelease ? Boolean(input.releases?.parent_portal) : false,
    blueprint_call: input.releases?.blueprint_call ?? true,
    follow_up_tasks: input.releases?.follow_up_tasks ?? true,
    case_compass: input.releases?.case_compass ?? true,
  };

  // Persist all 8 deliverables cleanly separated by audience & approvalState
  const parentApprovalState: "internal_draft" | "approved_published" =
    input.isFinalRelease && releases.parent_portal ? "approved_published" : "internal_draft";

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "comprehensive_records_review",
    audience: "internal_advocate",
    approvalState: input.isFinalRelease ? "approved_published" : "internal_draft",
    title: `Comprehensive Records Review — ${studentName}`,
    content: {
      reviewCode: review.reviewCode,
      intake: input.intake,
      profile: input.step2Profile,
      concernThreads: blueprintCallPackage.concernThreads,
      findings: input.step7Findings.findings,
      alignment: input.step6Alignment,
      humanApproved: review.approvalStatus === "approved",
    },
    createdByActor: opts.actorName,
  });

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "parent_friendly_summary",
    audience: "parent_safe",
    approvalState: parentApprovalState,
    title: `Blueprint Call Discussion Guide — ${studentName}`,
    content: parentFriendlySummary,
    createdByActor: opts.actorName,
  });

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "parent_concerns_statement",
    audience: "parent_safe",
    approvalState: parentApprovalState,
    title: `Proposed Parent Concerns Statement — ${studentName}`,
    content: { statement: parentConcernsStatement },
    createdByActor: opts.actorName,
  });

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "student_intelligence_update",
    audience: "internal_advocate",
    approvalState: input.isFinalRelease ? "approved_published" : "internal_draft",
    title: `Student Intelligence Update — ${studentName}`,
    content: input.step2Profile,
    createdByActor: opts.actorName,
  });

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "advocacy_recommendations",
    audience: "internal_advocate",
    approvalState: input.isFinalRelease ? "approved_published" : "internal_draft",
    title: `Advocacy Recommendations — ${studentName}`,
    content: { recommendations: input.step7Findings.findings },
    createdByActor: opts.actorName,
  });

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "evidence_vault_index",
    audience: "internal_advocate",
    approvalState: input.isFinalRelease ? "approved_published" : "internal_draft",
    title: `Supporting Evidence Index — ${studentName}`,
    content: {
      sourceSnapshotHash: input.intake.sourceSnapshotHash,
      documents: input.intake.documents,
      findingCitations: input.step7Findings.findings.flatMap((f) =>
        f.citations.map((c) => ({ findingCode: f.code, ...c }))
      ),
    },
    createdByActor: opts.actorName,
  });

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "outstanding_information_requests",
    audience: "internal_advocate",
    approvalState: input.isFinalRelease ? "approved_published" : "internal_draft",
    title: `Outstanding Information Requests — ${studentName}`,
    content: {
      missingRecords: input.intake.missingRecords,
      unreadableRecords: input.intake.unreadableRecords,
      concernInformationRequests: blueprintCallPackage.concernInformationRequests,
    },
    createdByActor: opts.actorName,
  });

  await persistRreDeliverable({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    deliverableKey: "blueprint_call_package",
    audience: "internal_advocate",
    approvalState: input.isFinalRelease ? "approved_published" : "internal_draft",
    title: `Blueprint Call Package — ${studentName}`,
    content: blueprintCallPackage,
    createdByActor: opts.actorName,
  });

  // When human advocate publishes parent-facing deliverables, snapshot each active concern's published wording
  if (input.isFinalRelease && releases.parent_portal && opts.actorUserId) {
    for (const th of concernThreads) {
      if (th.resolutionStatus !== "archived") {
        await markConcernPublishedSnapshot({
          studentContactId: opts.studentContactId,
          concernId: th.concernId,
          actorUserId: opts.actorUserId,
          actorName: opts.actorName,
        });
      }
    }
  }

  // Non-destructive, zero-duplicate sync into Meeting Workspace (reusing native MeetingTarget schema!)
  let meetingWorkspaceSynced = false;
  if (releases.blueprint_call) {
    try {
      const sectionMap: Record<string, string> = {
        substantive: "Annual Goals",
        implementation: "Special Education & Related Services",
        evaluation: "Evaluations & Assessments",
        procedural: "Procedural Safeguards & Parent Participation",
        improvement: "Annual Goals",
        clarification: "Present Levels (PLAAFP)",
      };

      const existingWs = await getWorkspaceByStudentId(opts.studentContactId);
      let existingTargets: any[] = [];
      if (existingWs?.meetingTargets) {
        try {
          const parsed = JSON.parse(existingWs.meetingTargets);
          if (Array.isArray(parsed)) existingTargets = parsed;
        } catch {}
      }
      const existingById = new Map<string, any>();
      const existingByConcernId = new Map<number, any>();
      for (const et of existingTargets) {
        if (et?.id) existingById.set(String(et.id), et);
        if (et?.linkedConcernId) existingByConcernId.set(Number(et.linkedConcernId), et);
      }

      const mergedTargetMap = new Map<string, any>();
      for (const et of existingTargets) {
        if (et?.id) mergedTargetMap.set(String(et.id), et);
      }

      // 1. Upsert concern-backed targets keyed deterministically by student + concernCode (ZERO duplicates on retries!)
      let nextOrder = 1;
      for (const th of concernThreads) {
        if (th.resolutionStatus === "archived") continue;
        const living = input.concerns.find((c) => c.id === th.concernId);
        const stableTargetId =
          th.linkedMeetingTargetId ||
          `rre-concern-${opts.studentContactId}-${th.concernCode}`;
        const prev = existingByConcernId.get(th.concernId) || existingById.get(stableTargetId);
        const parentConfirmed =
          th.parentDecisionStatus === "confirmed" ||
          th.parentDecisionStatus === "corrected_and_confirmed";
        const activeAsk = parentConfirmed
          ? th.parentConfirmedWrittenRequest || th.parentConfirmedQuestion
          : th.proposedWrittenRequest || th.proposedBlueprintQuestion;
        const cleanAsk = sanitizeParentFacingSentence(activeAsk);
        const whatWeFoundText = sanitizeParentFacingSentence(
          [th.whatRecordsShow, th.whatRemainsUnknown].filter(Boolean).join(" ")
        );
        const sourceList =
          th.evidenceLinks.length > 0
            ? th.evidenceLinks.map((e) => e.locator)
            : [th.originalSourceLabel];

        const targetObj = {
          ...(prev || {}),
          id: stableTargetId,
          externalTargetId: th.linkedFindingCodes[0] || th.concernCode,
          targetName:
            prev?.targetName && parentConfirmed
              ? prev.targetName
              : `${th.concernCode}: ${living?.title || "Parent Concern"}`,
          iepSection: prev?.iepSection || "Accommodations / Supports",
          sectionOrder: prev?.sectionOrder ?? nextOrder,
          targetOrder: prev?.targetOrder ?? nextOrder,
          quickAdvocateSayThis: cleanAsk,
          fullAdvocateScript: `${th.concernCode} · Original Parent Words: "${th.originalWords}".${th.parentCorrectionText ? ` Parent Correction: "${th.parentCorrectionText}".` : ""} Evidence (${th.evidenceStatus}): ${whatWeFoundText} Proposed ask: ${cleanAsk}`,
          putItHereLocation: prev?.putItHereLocation || "Parent Concerns & Accommodations / Supports",
          possibleIepWording: cleanAsk,
          whyWeWantIt: `Addresses parent concern ${th.concernCode} with student-specific classroom data and supports.`,
          supportingEvidence: `${whatWeFoundText} (${sourceList.join("; ")})`,
          sources: sourceList,
          ifTeamDisagrees:
            "Request Prior Written Notice (34 C.F.R. § 300.503) explaining the student-specific data relied upon and attach the family's written concern and correction to the IEP.",
          // 4-part Blueprint fields directly on MeetingTarget (no duplicate tracker!)
          linkedConcernId: th.concernId,
          linkedConcernCode: th.concernCode,
          concernOriginalWords: th.originalWords,
          concernOriginalSpeaker: th.originalSpeaker,
          concernOriginalAttributionKind: th.originalAttributionKind,
          concernParentCorrection: th.parentCorrectionText || undefined,
          concernWhatWeChecked: sanitizeParentFacingSentence(th.whatWeChecked),
          concernWhatWeFoundOrStillNeed: whatWeFoundText,
          concernWhatYouWantToAsk: sanitizeParentFacingSentence(
            parentConfirmed
              ? th.parentConfirmedWrittenRequest || th.parentConfirmedQuestion
              : th.proposedBlueprintQuestion || th.proposedWrittenRequest
          ),
          concernEvidenceStatus: th.evidenceStatus,
          concernParentDecisionStatus: th.parentDecisionStatus,
          concernAdvocateVerificationStatus: th.advocateVerificationStatus,
          concernResolutionStatus: th.resolutionStatus,
          concernReopenedForReview: th.reopenedForReview,
          concernReopenedReason: th.reopenedReason || undefined,
          concernConflictingAccounts: th.conflictingAccounts,
          concernSmallestUsefulRequest: th.smallestUsefulRequest,
          concernRevisionCount: th.revisions.length,
          // Standard MeetingTarget parent fields
          parentWhatWeFound: whatWeFoundText,
          parentWhyWeWantIt: `Answers the family's question about "${th.originalWords}" using student-specific evidence.`,
          parentWhatWeWant: cleanAsk,
          parentInput:
            th.parentCorrectionText ||
            prev?.parentInput ||
            sanitizeParentFacingSentence(th.proposedBlueprintQuestion),
          parentSupportingEvidence: sourceList.join(" · "),
          parentReviewStatus:
            prev?.parentReviewStatus ||
            (parentConfirmed ? "parent_approved" : "review_with_parent"),
          blueprintDestination:
            prev?.blueprintDestination ||
            (parentConfirmed
              ? "final_meeting_plan"
              : th.parentDecisionStatus === "deferred"
              ? "set_aside"
              : th.parentDecisionStatus === "declined"
              ? "parent_doesnt_want"
              : "keep_in_blueprint"),
          parentPriorityOrder: th.parentPriorityRank ?? prev?.parentPriorityOrder,
          requestRaised: Boolean(prev?.requestRaised ?? false),
          meetingStatus: prev?.meetingStatus || "NOT_DISCUSSED",
          pwnNeeded: Boolean(prev?.pwnNeeded ?? false),
          addedToIep: Boolean(prev?.addedToIep ?? false),
          followUpNeeded: Boolean(prev?.followUpNeeded ?? false),
        };
        mergedTargetMap.set(stableTargetId, targetObj);
        nextOrder++;
      }

      // 2. Upsert remaining non-concern findings deterministically by stable dedupKey (ZERO duplicates on retries!)
      for (const f of input.step7Findings.findings) {
        if (!f.dispatchedTo.includes("blueprint_call") && !f.dispatchedTo.includes("meeting_runner")) {
          continue;
        }
        if ((f.relatedConcernIds?.length ?? 0) > 0 && f.dedupKey.startsWith("concern:")) {
          continue; // Already represented by the stable concern-backed MeetingTarget above!
        }
        const stableId = `rre-finding-${opts.studentContactId}-${f.dedupKey.replace(/[^a-z0-9_-]+/gi, "-")}`;
        const prev = existingById.get(stableId);
        const cleanTitle = sanitizeParentFacingSentence(f.title);
        const cleanIssue = sanitizeParentFacingSentence(f.issue);
        const cleanImpact = sanitizeParentFacingSentence(f.impact);
        const cleanRec = sanitizeParentFacingSentence(f.recommendation);
        const sourceList =
          f.citations.length > 0
            ? f.citations.map((c) => c.label)
            : [f.evidenceText || "Records Review"];
        const iepSection = sectionMap[f.category] || "Annual Goals";

        mergedTargetMap.set(stableId, {
          ...(prev || {}),
          id: stableId,
          externalTargetId: f.code,
          targetName: prev?.targetName || cleanTitle,
          iepSection: prev?.iepSection || iepSection,
          sectionOrder: prev?.sectionOrder ?? nextOrder,
          targetOrder: prev?.targetOrder ?? nextOrder,
          quickAdvocateSayThis: prev?.quickAdvocateSayThis || cleanRec,
          fullAdvocateScript: `${f.code} (${f.priority.toUpperCase()}): ${f.issue} ${f.ideaRule ? `Reference: ${f.ideaRule}. ` : ""}Proposed request: ${f.recommendation}`,
          putItHereLocation: prev?.putItHereLocation || iepSection,
          possibleIepWording: prev?.possibleIepWording || cleanRec,
          whyWeWantIt: cleanImpact,
          supportingEvidence: `${f.evidenceText}${sourceList.length > 0 ? ` (${sourceList.join("; ")})` : ""}`,
          sources: sourceList,
          ifTeamDisagrees:
            "Request Prior Written Notice (34 C.F.R. § 300.503) documenting the specific data relied upon and attach parent concerns to the IEP.",
          parentWhatWeFound: cleanIssue,
          parentWhyWeWantIt: cleanImpact,
          parentWhatWeWant: cleanRec,
          parentInput:
            prev?.parentInput ||
            "Does this match what you are seeing at home and school? Would you like to include this recommendation in our meeting plan?",
          parentSupportingEvidence: sourceList.join(" · "),
          parentReviewStatus: prev?.parentReviewStatus || "review_with_parent",
          blueprintDestination: prev?.blueprintDestination || "keep_in_blueprint",
          requestRaised: Boolean(prev?.requestRaised ?? false),
          meetingStatus: prev?.meetingStatus || "NOT_DISCUSSED",
          pwnNeeded: Boolean(prev?.pwnNeeded ?? false),
          addedToIep: Boolean(prev?.addedToIep ?? false),
          followUpNeeded: Boolean(prev?.followUpNeeded ?? false),
        });
        nextOrder++;
      }

      const rawTargets = Array.from(mergedTargetMap.values());
      const targets = enrichTargetsSequentiallyWithWaypointVoice(rawTargets, {
        studentName,
        forceOverwriteEdited: false,
      }).updatedTargets;

      const intelFindings = input.step7Findings.findings.map((f) => ({
        id: f.id,
        category: f.category,
        section: sectionMap[f.category] || "Present Levels",
        text: `${f.code}: ${f.title} — ${f.issue}`,
        quote: f.evidenceText,
        status: f.priority === "urgent" ? "important" : "keep",
        advocateConfirmed: input.isFinalRelease,
        aiGeneratedDraft: !input.isFinalRelease,
        priority: f.priority === "urgent" || f.priority === "high" ? "high" : "medium",
        proposedQuestion: f.proposedBlueprintQuestion || f.recommendation,
        whyItMatters: f.impact,
        sourceRef: f.citations[0]
          ? {
              documentId: f.citations[0].fileId ?? 0,
              fileName: f.citations[0].label,
              pdfPageNumber: f.citations[0].pageNumber,
              verificationStatus: f.citations[0].fileId ? "verified" : "unverified",
            }
          : undefined,
      }));

      const parentIntel = input.concerns.map((c) => {
        const th = threadsByConcernId.get(c.id);
        return {
          id: `pc-${c.id}`,
          topic: `${c.concernCode} · ${c.title}`,
          concern: th?.originalWords || c.subtitle || c.title,
          source: c.sources.map((s) => s.sourceLabel).join(", "),
          status: "keep",
        };
      });

      const wsPayload = {
        studentContactId: opts.studentContactId,
        title: existingWs?.title || `Blueprint Call & IEP Prep — ${studentName}`,
        status: (existingWs?.status as any) || ("PREPARING" as const),
        iepIntelFindings: JSON.stringify(intelFindings),
        parentIntelConcerns: JSON.stringify(parentIntel),
        parentConcernStatement: parentConcernsStatement,
        pcsApproved: existingWs?.pcsApproved ?? false,
        meetingTargets: JSON.stringify(targets),
      };
      if (existingWs) {
        await updateWorkspace(existingWs.id, wsPayload);
      } else {
        await createWorkspace(wsPayload);
      }
      meetingWorkspaceSynced = true;
    } catch (err) {
      console.warn("[RRE Station 09] Meeting Workspace draft sync warning:", err);
    }
  }

  // Create Pending Case Compass Draft (Decision #5: ALWAYS a pending draft, NEVER auto-published!)
  let caseCompassDraftId: number | null = null;
  if (releases.case_compass) {
    try {
      const caseId = student?.caseId || input.intake.caseId || `CASE-${opts.studentContactId}`;
      const urgentCount = input.step7Findings.findings.filter((f) => f.priority === "urgent").length;
      const draft = await createCaseCompassDraft({
        caseId,
        studentId: opts.studentContactId,
        sourceType: "records_review_engine",
        meetingId: `rre-review-${opts.reviewId}`,
        currentStatus: input.isFinalRelease
          ? `Records review finalized (${input.step7Findings.findings.length} prioritized discussion topics ready for Blueprint Call).`
          : `Records review draft prepared (${input.step7Findings.findings.length} preliminary topics awaiting advocate review).`,
        nextStep:
          input.intake.missingRecords.length > 0
            ? `Follow up on outstanding school records and review Blueprint Call priorities`
            : `Review Blueprint Call discussion guide together`,
        whoHasBall: "Waypoint Advocacy Team & Family",
        ideaRiskLevel: urgentCount > 0 ? "High" : input.step7Findings.findings.length > 0 ? "Moderate" : "Low",
        sourceReferences: JSON.stringify(
          input.intake.documents.slice(0, 8).map((d) => ({ fileId: d.fileId, fileName: d.fileName }))
        ),
        unresolvedIssues: JSON.stringify(
          input.intake.missingRecords.map((m) => m.label)
        ),
        createdBy: opts.actorName,
      });
      caseCompassDraftId = draft?.id ?? null;
    } catch (err) {
      console.warn("[RRE Station 09] Case Compass pending draft warning:", err);
    }
  }

  const step9State = {
    reviewId: review.reviewCode,
    deliverables: [
      { id: "comprehensive", label: "Comprehensive Records Review", iconKey: "comprehensive" as const, included: true },
      { id: "parent_summary", label: "Parent-Friendly Review Summary", iconKey: "parent_summary" as const, included: true },
      { id: "profile", label: "Updated Student Profile", iconKey: "profile" as const, included: true },
      { id: "concerns", label: "Updated Parent Concerns", iconKey: "concerns" as const, included: true },
      { id: "recommendations", label: "Advocacy Recommendations", iconKey: "recommendations" as const, included: true },
      { id: "evidence", label: "Supporting Evidence (Vault)", iconKey: "evidence" as const, included: true },
      { id: "requests", label: "Outstanding Information Requests", iconKey: "requests" as const, included: true },
    ],
    releases,
    finalized: input.isFinalRelease,
    finalizedAt: input.isFinalRelease ? new Date().toISOString() : null,
    finalizedByName: input.isFinalRelease ? opts.actorName : null,
    blueprintCallPackageReady: true,
    meetingWorkspaceSynced,
    caseCompassDraftId,
    updatedAt: new Date().toISOString(),
  };

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 9,
    stageKey: "dispatch_terminal",
    actorType: opts.actorType,
    aiPreparedPayload: step9State,
    workingPayload: step9State,
    preparationStatus: "prepared",
  });

  if (input.isFinalRelease) {
    const locked = await finalizeAndLockRreReview({
      reviewId: opts.reviewId,
      expectedVersion: input.expectedVersion ?? review.version,
      actorType: "human_advocate",
      actorUserId: opts.actorUserId!,
      actorName: opts.actorName,
    });
    return {
      step9State,
      review: locked,
      blueprintCallPackage,
      parentFriendlySummary,
      parentConcernsStatement,
      caseCompassDraftId,
      meetingWorkspaceSynced,
    };
  }

  // Non-final automated packaging: set releaseStatus='draft_packaged' ONLY (NEVER finalized or approved!)
  const refreshed = await getRreReviewById(opts.reviewId);
  if (refreshed && !refreshed.lockedAt) {
    await updateRreReviewWithOptimisticLock({
      reviewId: opts.reviewId,
      expectedVersion: refreshed.version,
      actorType: opts.actorType,
      actorUserId: opts.actorUserId ?? null,
      actorName: opts.actorName,
      patch: {
        currentStep: 9,
        releaseStatus: "draft_packaged",
        sourceSnapshotHash: input.intake.sourceSnapshotHash,
      },
      auditSummary: `Packaged internal unapproved Records Review & Blueprint Call drafts (${input.step7Findings.findings.length} findings).`,
    });
  }

  return {
    step9State,
    review: (await getRreReviewById(opts.reviewId))!,
    blueprintCallPackage,
    parentFriendlySummary,
    parentConcernsStatement,
    caseCompassDraftId,
    meetingWorkspaceSynced,
  };
}
