/**
 * Dedicated Drizzle Schema Module for Records Review Engine v2 (Phase 01)
 *
 * Kept strictly separate from `drizzle/schema.ts` to preserve existing SHA-256 schema integrity
 * safeguards while providing normalized multi-cycle versioned review cycles, frozen source
 * snapshots, stage artifacts, findings, QA exceptions, deliverables, idempotent dispatch
 * receipts, D1-native atomic lease job queues, Scope A/B AI policy configuration, and an
 * append-only immutable audit trail.
 */
import { sqliteTable, text, integer, uniqueIndex, index } from "drizzle-orm/sqlite-core";

export const rreReviews = sqliteTable(
  "rre_reviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewCode: text("review_code").notNull().unique(),
    studentContactId: integer("student_contact_id").notNull(),
    parentContactId: integer("parent_contact_id"),
    caseId: text("case_id"),
    cycleNumber: integer("cycle_number").notNull().default(1),
    parentReviewId: integer("parent_review_id"),
    reviewKind: text("review_kind").notNull().default("comprehensive"), // comprehensive | supplemental
    linkedTaskId: integer("linked_task_id"),
    linkedTaskKind: text("linked_task_kind"), // general | project
    operatingMode: text("operating_mode").notNull().default("guided"), // guided | assisted | fully_automated
    triggerSource: text("trigger_source").notNull().default("manual"), // manual | blueprint_safety_net | task_launch | automation
    currentStep: integer("current_step").notNull().default(1), // 1..9

    // Strict 4-axis state separation (automation can NEVER mutate human verification or approval)
    preparationStatus: text("preparation_status").notNull().default("not_started"), // not_started | queued | running | prepared | partial_with_exceptions | failed | stale
    humanVerificationStatus: text("human_verification_status").notNull().default("unverified"), // unverified | in_review | verified | needs_correction
    approvalStatus: text("approval_status").notNull().default("unapproved"), // unapproved | approved | superseded
    releaseStatus: text("release_status").notNull().default("unreleased"), // unreleased | draft_packaged | partially_dispatched | finalized

    version: integer("version").notNull().default(1), // optimistic concurrency token
    sourceSnapshotHash: text("source_snapshot_hash"),
    startedByUserId: integer("started_by_user_id"),
    startedByName: text("started_by_name"),
    lastEditedByUserId: integer("last_edited_by_user_id"),
    lastEditedByName: text("last_edited_by_name"),
    lastEditedAt: text("last_edited_at"),

    // Human-only approval attribution (strictly NULL during automated runs)
    approvedByUserId: integer("approved_by_user_id"),
    approvedByEmployeeId: text("approved_by_employee_id"),
    approvedByName: text("approved_by_name"),
    approvedAt: text("approved_at"),
    approvalSnapshotHash: text("approval_snapshot_hash"),

    finalizedByUserId: integer("finalized_by_user_id"),
    finalizedByName: text("finalized_by_name"),
    finalizedAt: text("finalized_at"),
    lockedAt: text("locked_at"), // non-null => immutable read-only historical review

    handoffNotes: text("handoff_notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    studentCycleIdx: index("idx_rre_reviews_student_cycle").on(t.studentContactId, t.cycleNumber),
    studentReleaseIdx: index("idx_rre_reviews_student_release").on(t.studentContactId, t.releaseStatus),
  })
);

export const rreSourceSnapshots = sqliteTable(
  "rre_source_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    snapshotVersion: integer("snapshot_version").notNull().default(1),
    capturedAt: text("captured_at").notNull(),
    vaultFilesJson: text("vault_files_json").notNull().default("[]"),
    commWatermarkAt: text("comm_watermark_at"),
    sourceCountsJson: text("source_counts_json").notNull().default("{}"),
    snapshotHash: text("snapshot_hash").notNull(),
    capturedByUserId: integer("captured_by_user_id"),
  },
  (t) => ({
    reviewSnapUnique: uniqueIndex("uq_rre_source_snapshots_review_ver").on(
      t.reviewId,
      t.snapshotVersion
    ),
  })
);

export const rreStageArtifacts = sqliteTable(
  "rre_stage_artifacts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    stageNumber: integer("stage_number").notNull(), // 1..9
    stageKey: text("stage_key").notNull(),
    aiPreparedJson: text("ai_prepared_json"), // immutable latest AI preparation output
    workingJson: text("working_json").notNull().default("{}"), // editable working payload
    preparationStatus: text("preparation_status").notNull().default("not_started"),
    aiProvider: text("ai_provider"),
    aiModel: text("ai_model"),
    aiPreparedAt: text("ai_prepared_at"),
    humanVerifiedCount: integer("human_verified_count").notNull().default(0),
    totalItemsCount: integer("total_items_count").notNull().default(0),
    humanConfirmedByUserId: integer("human_confirmed_by_user_id"),
    humanConfirmedAt: text("human_confirmed_at"),
    version: integer("version").notNull().default(1),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    reviewStageUnique: uniqueIndex("uq_rre_stage_artifacts_review_stage").on(
      t.reviewId,
      t.stageNumber
    ),
  })
);

export const rreFindings = sqliteTable(
  "rre_findings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    findingCode: text("finding_code").notNull(),
    category: text("category").notNull(), // procedural | substantive | implementation | evaluation | improvement | clarification
    priority: text("priority").notNull().default("discussion"), // urgent | high | discussion | routine | deferred
    title: text("title").notNull(),
    issue: text("issue").notNull(),
    impact: text("impact").notNull().default(""),
    evidenceText: text("evidence_text").notNull().default(""),
    ideaRule: text("idea_rule").notNull().default(""),
    recommendation: text("recommendation").notNull().default(""),
    relatedConcernIdsJson: text("related_concern_ids_json").notNull().default("[]"),
    citationsJson: text("citations_json").notNull().default("[]"),
    plannedRoutesJson: text("planned_routes_json").notNull().default("[]"),
    origin: text("origin").notNull().default("ai_prepared"), // ai_prepared | advocate_created | advocate_edited
    humanStatus: text("human_status").notNull().default("pending"), // pending | verified | dismissed
    verifiedByUserId: integer("verified_by_user_id"),
    verifiedAt: text("verified_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    reviewCodeUnique: uniqueIndex("uq_rre_findings_review_code").on(t.reviewId, t.findingCode),
    studentIdx: index("idx_rre_findings_student").on(t.studentContactId),
  })
);

export const rreQaExceptions = sqliteTable(
  "rre_qa_exceptions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    findingId: integer("finding_id"),
    exceptionCode: text("exception_code").notNull(),
    ruleKey: text("rule_key").notNull(), // missing_document | ocr_failed | worker_unavailable | unverified_citation | legal_rule_unverified | unaddressed_concern | stale_record | unrouted_urgent
    severity: text("severity").notNull().default("clarify"), // unsupported | clarify
    status: text("status").notNull().default("open"), // open | resolved | documented_limitation
    message: text("message").notNull(),
    resolutionNote: text("resolution_note"),
    resolvedByUserId: integer("resolved_by_user_id"),
    resolvedAt: text("resolved_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    reviewStatusIdx: index("idx_rre_qa_exceptions_review_status").on(t.reviewId, t.status),
  })
);

export const rreDeliverables = sqliteTable(
  "rre_deliverables",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    deliverableKey: text("deliverable_key").notNull(),
    audience: text("audience").notNull().default("advocate_internal"), // advocate_internal | parent_facing
    included: integer("included").notNull().default(1),
    storageKey: text("storage_key"),
    fileId: integer("file_id"),
    contentHash: text("content_hash"),
    generatedAt: text("generated_at"),
    publishedToPortalAt: text("published_to_portal_at"),
  },
  (t) => ({
    reviewKeyUnique: uniqueIndex("uq_rre_deliverables_review_key").on(t.reviewId, t.deliverableKey),
  })
);

export const rreDispatchExecutions = sqliteTable(
  "rre_dispatch_executions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    routeKey: text("route_key").notNull(), // case_records | parent_portal | blueprint_call | follow_up_tasks | case_compass
    dispatchCycle: integer("dispatch_cycle").notNull().default(1),
    status: text("status").notNull().default("pending"), // pending | succeeded | failed | skipped
    targetRefsJson: text("target_refs_json").notNull().default("{}"),
    executedByUserId: integer("executed_by_user_id"),
    executedAt: text("executed_at"),
    errorMessage: text("error_message"),
  },
  (t) => ({
    reviewRouteCycleUnique: uniqueIndex("uq_rre_dispatch_review_route_cycle").on(
      t.reviewId,
      t.routeKey,
      t.dispatchCycle
    ),
  })
);

export const rreJobs = sqliteTable(
  "rre_jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    operatingMode: text("operating_mode").notNull().default("fully_automated"), // guided | assisted | fully_automated
    triggerSource: text("trigger_source").notNull().default("manual"), // manual | blueprint_safety_net | task_launch | automation
    aiPolicyMode: text("ai_policy_mode").notNull().default("cloud_approved"), // cloud_approved | local_only_ai | controlled_hybrid
    status: text("status").notNull().default("queued"), // queued | running | paused | completed | completed_with_exceptions | failed | canceled
    currentStage: integer("current_stage").notNull().default(1),
    progressPercent: integer("progress_percent").notNull().default(0),
    progressLabel: text("progress_label").notNull().default("Queued for preparation"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    requestedByUserId: integer("requested_by_user_id"),
    startedAt: text("started_at"),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    reviewStatusIdx: index("idx_rre_jobs_review_status").on(t.reviewId, t.status),
  })
);

export const rreJobSteps = sqliteTable(
  "rre_job_steps",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    jobId: integer("job_id").notNull(),
    reviewId: integer("review_id").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    stageNumber: integer("stage_number").notNull(), // 1..9
    stepOrder: integer("step_order").notNull().default(0),
    stepKey: text("step_key").notNull(),
    capability: text("capability").notNull(), // intake | ocr | extract | infer | embed | compile | dispatch_draft
    executionTarget: text("execution_target").notNull().default("cloud"), // cloud | local_worker
    payloadJson: text("payload_json").notNull().default("{}"),
    resultJson: text("result_json"),
    status: text("status").notNull().default("queued"), // queued | running | completed | failed | canceled | worker_unavailable
    attemptCount: integer("attempt_count").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    workerId: text("worker_id"),
    leaseToken: text("lease_token"),
    leaseExpiresAt: text("lease_expires_at"),
    lastHeartbeatAt: text("last_heartbeat_at"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    claimIdx: index("idx_rre_job_steps_claim").on(
      t.status,
      t.executionTarget,
      t.capability,
      t.leaseExpiresAt
    ),
    jobOrderIdx: index("idx_rre_job_steps_job_order").on(t.jobId, t.stepOrder),
  })
);

export const rreAiPolicyConfig = sqliteTable("rre_ai_policy_config", {
  id: integer("id").primaryKey(), // singleton row id = 1
  // Scope A: AI inference routing policy (distinct from data storage residency)
  aiRoutingMode: text("ai_routing_mode").notNull().default("cloud_approved"), // cloud_approved | local_only_ai | controlled_hybrid
  hybridCapabilityMapJson: text("hybrid_capability_map_json").notNull().default("{}"),
  failClosedLocalOnly: integer("fail_closed_local_only").notNull().default(1),
  localWorkerLeaseTtlSec: integer("local_worker_lease_ttl_sec").notNull().default(120),
  localWorkerUnavailableTimeoutSec: integer("local_worker_unavailable_timeout_sec")
    .notNull()
    .default(600),
  // Explicit Scope B distinction in administrative settings
  storageResidencyMode: text("storage_residency_mode")
    .notNull()
    .default("hosted_cloud_storage"), // hosted_cloud_storage | offline_local_storage_future
  // Full Automation Blueprint Call safety net settings
  blueprintSafetyNetEnabled: integer("blueprint_safety_net_enabled").notNull().default(1),
  blueprintSafetyNetLeadHours: integer("blueprint_safety_net_lead_hours").notNull().default(72),
  updatedByUserId: integer("updated_by_user_id"),
  updatedAt: text("updated_at").notNull(),
});

export const rreAuditLog = sqliteTable(
  "rre_audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    actorType: text("actor_type").notNull(), // human_advocate | background_automation | local_worker | system
    actorUserId: integer("actor_user_id"),
    actorEmployeeId: text("actor_employee_id"),
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    stageNumber: integer("stage_number"),
    summary: text("summary").notNull(),
    diffJson: text("diff_json"),
    snapshotHash: text("snapshot_hash"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    reviewCreatedIdx: index("idx_rre_audit_log_review_created").on(t.reviewId, t.createdAt),
    studentIdx: index("idx_rre_audit_log_student").on(t.studentContactId),
  })
);
