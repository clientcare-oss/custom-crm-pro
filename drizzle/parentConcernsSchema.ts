import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Persistent Living Parent Concerns Registry Schema
 *
 * Dedicated schema module (keeps `drizzle/schema.ts` SHA-256 hash untouched).
 * Connects Records Review (Station 03), Blueprint Call, Parent Concerns Statements,
 * Meeting Runner, and Case Compass around a single living source of truth.
 */
export const rreParentConcerns = sqliteTable(
  "rre_parent_concerns",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    concernCode: text("concern_code").notNull(), // e.g. PC-01, PC-02
    studentContactId: integer("student_contact_id").notNull(),
    parentContactId: integer("parent_contact_id"),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull().default(""),
    normalizedKey: text("normalized_key").notNull(),
    category: text("category").notNull().default("general"),
    priority: text("priority").notNull().default("Medium"), // High | Medium | Low
    // active | in_progress | awaiting_implementation | resolved | archived
    status: text("status").notNull().default("active"),
    firstRaisedAt: text("first_raised_at").notNull(),
    lastDiscussedAt: text("last_discussed_at").notNull(),
    advocateNotes: text("advocate_notes").notNull().default(""),
    highlightKeywordsJson: text("highlight_keywords_json").notNull().default("[]"),
    verifiedByUserId: integer("verified_by_user_id"),
    verifiedAt: text("verified_at"),
    resolvedByUserId: integer("resolved_by_user_id"),
    resolvedAt: text("resolved_at"),
    mergedIntoConcernId: integer("merged_into_concern_id"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    studentCodeUniq: uniqueIndex("uq_rre_parent_concerns_student_code").on(
      t.studentContactId,
      t.concernCode
    ),
    studentStatusIdx: index("idx_rre_parent_concerns_student_status").on(
      t.studentContactId,
      t.status
    ),
  })
);

export const rreParentConcernSources = sqliteTable(
  "rre_parent_concern_sources",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    concernId: integer("concern_id").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    // discovery_call | email | phone_call | advocate_note | transcript | previous_meeting | intake_form | evaluation_report | iep_document | manual
    sourceKind: text("source_kind").notNull(),
    sourceRefId: text("source_ref_id").notNull(),
    sourceLabel: text("source_label").notNull(),
    sourceDate: text("source_date").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    fileId: integer("file_id"),
    pageNumber: integer("page_number"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    concernSourceUniq: uniqueIndex("uq_rre_parent_concern_sources_dedup").on(
      t.concernId,
      t.sourceKind,
      t.sourceRefId
    ),
    studentIdx: index("idx_rre_parent_concern_sources_student").on(
      t.studentContactId,
      t.concernId
    ),
  })
);

/**
 * End-to-End 4-Part Concern Tracking Thread (1:1 with `rre_parent_concerns.id`)
 *
 * Separately stores & attributes:
 *  1. Parent's original words + source + speaker + attribution kind (immutable original account)
 *  2. Crofty's proposed interpretation & Question Bank candidates vs. advocate edits & ambiguity
 *  3. Record-grounded investigation (what we checked, planned vs delivered, partial/conflicting/missing)
 *  4. Four strictly independent human/system decision axes:
 *     - evidenceStatus ("What do we know?")
 *     - advocateVerificationStatus ("Who checked it?")
 *     - parentDecisionStatus ("What do they want us to ask?")
 *     - resolutionStatus ("What happened afterward?")
 */
export const rreConcernThreads = sqliteTable(
  "rre_concern_threads",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    concernId: integer("concern_id").notNull().unique(),
    concernCode: text("concern_code").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    caseId: text("case_id"),

    // 1. Immutable original parent account & source attribution
    originalWords: text("original_words").notNull(),
    originalSpeaker: text("original_speaker").notNull().default("Parent"),
    // direct_quote | parent_written | transcript_excerpt | advocate_summary
    originalAttributionKind: text("original_attribution_kind").notNull().default("direct_quote"),
    originalSourceKind: text("original_source_kind").notNull().default("discovery_call"),
    originalSourceRefId: text("original_source_ref_id").notNull().default(""),
    originalSourceLabel: text("original_source_label").notNull().default("Discovery Call"),
    originalSourceDate: text("original_source_date").notNull(),
    originalTimestampRef: text("original_timestamp_ref"),

    // 2. Crofty proposed framing (separately attributed) + advocate-editable review question
    croftyProposedInterpretation: text("crofty_proposed_interpretation").notNull().default(""),
    croftyAlternateReadingsJson: text("crofty_alternate_readings_json").notNull().default("[]"),
    questionBankMatchesJson: text("question_bank_matches_json").notNull().default("[]"),
    advocateInterpretation: text("advocate_interpretation").notNull().default(""),
    advocacyQuestionsJson: text("advocacy_questions_json").notNull().default("[]"),
    whatEvidenceWouldAnswerIt: text("what_evidence_would_answer_it").notNull().default(""),
    whereToLookJson: text("where_to_look_json").notNull().default("[]"),
    ambiguityFlag: integer("ambiguity_flag").notNull().default(0),
    ambiguityQuestion: text("ambiguity_question").notNull().default(""),
    studentContextJson: text("student_context_json").notNull().default("{}"),

    // 3. Record-grounded investigation & evidence status (Axis 1: "What do we know?")
    // answered | partial | conflicting | missing_evidence | unanswered
    evidenceStatus: text("evidence_status").notNull().default("unanswered"),
    whatWeChecked: text("what_we_checked").notNull().default(""),
    whatRecordsShow: text("what_records_show").notNull().default(""),
    whatRemainsUnknown: text("what_remains_unknown").notNull().default(""),
    plannedVsDeliveredJson: text("planned_vs_delivered_json").notNull().default("{}"),
    conflictingAccountsJson: text("conflicting_accounts_json").notNull().default("[]"),
    smallestUsefulRequest: text("smallest_useful_request").notNull().default(""),
    proposedBlueprintQuestion: text("proposed_blueprint_question").notNull().default(""),
    proposedWrittenRequest: text("proposed_written_request").notNull().default(""),
    linkedFindingCodesJson: text("linked_finding_codes_json").notNull().default("[]"),
    analyzedDocIdsJson: text("analyzed_doc_ids_json").notNull().default("[]"),
    lastAnalyzedSnapshotHash: text("last_analyzed_snapshot_hash"),
    reopenedForReview: integer("reopened_for_review").notNull().default(0),
    reopenedReason: text("reopened_reason").notNull().default(""),
    reopenedAt: text("reopened_at"),

    // 4a. Advocate verification (Axis 2: "Who checked it?" — human only)
    // unverified | verified | needs_revision
    advocateVerificationStatus: text("advocate_verification_status").notNull().default("unverified"),
    advocateVerifiedByUserId: integer("advocate_verified_by_user_id"),
    advocateVerifiedByName: text("advocate_verified_by_name"),
    advocateVerifiedAt: text("advocate_verified_at"),

    // 4b. Parent Blueprint decision (Axis 3: "What do they want us to ask?" — human only)
    // pending_discussion | confirmed | corrected_and_confirmed | deferred | declined
    parentDecisionStatus: text("parent_decision_status").notNull().default("pending_discussion"),
    parentPriorityRank: integer("parent_priority_rank"),
    parentCorrectionText: text("parent_correction_text").notNull().default(""),
    parentConfirmedQuestion: text("parent_confirmed_question").notNull().default(""),
    parentConfirmedWrittenRequest: text("parent_confirmed_written_request").notNull().default(""),
    parentDecisionNote: text("parent_decision_note").notNull().default(""),
    parentDecidedAt: text("parent_decided_at"),
    parentDecisionRecordedByUserId: integer("parent_decision_recorded_by_user_id"),
    parentDecisionRecordedByName: text("parent_decision_recorded_by_name"),
    publishedSnapshotVersion: integer("published_snapshot_version").notNull().default(0),
    publishedWordingHistoryJson: text("published_wording_history_json").notNull().default("[]"),

    // 4c. Follow-through & resolution (Axis 4: "What happened afterward?" — human only)
    // open | awaiting_school_response | implementation_pending | resolved | archived
    resolutionStatus: text("resolution_status").notNull().default("open"),
    schoolResponseSummary: text("school_response_summary").notNull().default(""),
    implementationEvidenceSummary: text("implementation_evidence_summary").notNull().default(""),
    proposedTranscriptMatchJson: text("proposed_transcript_match_json"),
    linkedMeetingTargetId: text("linked_meeting_target_id"),
    resolvedByUserId: integer("resolved_by_user_id"),
    resolvedByName: text("resolved_by_name"),
    resolvedAt: text("resolved_at"),

    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    studentIdx: index("idx_rre_concern_threads_student").on(t.studentContactId, t.evidenceStatus),
    studentCodeUniq: uniqueIndex("uq_rre_concern_threads_student_code").on(
      t.studentContactId,
      t.concernCode
    ),
  })
);

/** Append-only revision history preserving original accounts, Crofty proposals, advocate edits, parent corrections, and reopenings. */
export const rreConcernRevisions = sqliteTable(
  "rre_concern_revisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    concernId: integer("concern_id").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    revisionNumber: integer("revision_number").notNull(),
    // original_captured | crofty_proposed | advocate_edited | advocate_verified | parent_corrected | parent_confirmed | parent_deferred | document_reopened | published_snapshot | transcript_match_suggested | human_resolved
    eventType: text("event_type").notNull(),
    actorType: text("actor_type").notNull(), // parent | human_advocate | crofty_ai | background_automation | system
    actorUserId: integer("actor_user_id"),
    actorName: text("actor_name").notNull(),
    summary: text("summary").notNull(),
    previousValueJson: text("previous_value_json"),
    newValueJson: text("new_value_json"),
    sourceLocator: text("source_locator"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    concernRevIdx: index("idx_rre_concern_revisions_concern").on(t.concernId, t.revisionNumber),
    studentIdx: index("idx_rre_concern_revisions_student").on(t.studentContactId),
  })
);

/** M:N evidence link table enabling one piece of student evidence to inform multiple concerns. */
export const rreConcernEvidenceLinks = sqliteTable(
  "rre_concern_evidence_links",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    concernId: integer("concern_id").notNull(),
    studentContactId: integer("student_contact_id").notNull(),
    fileId: integer("file_id"),
    fileName: text("file_name").notNull(),
    documentVersion: text("document_version").notNull().default(""),
    pageNumber: integer("page_number"),
    sectionLabel: text("section_label").notNull().default(""),
    locator: text("locator").notNull(),
    recordGroup: text("record_group").notNull().default("other"),
    perspective: text("perspective").notNull().default("student_record"),
    excerpt: text("excerpt").notNull().default(""),
    reviewId: integer("review_id"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    dedupUniq: uniqueIndex("uq_rre_concern_evidence_dedup").on(t.concernId, t.locator),
    studentFileIdx: index("idx_rre_concern_evidence_student_file").on(
      t.studentContactId,
      t.fileId
    ),
  })
);
