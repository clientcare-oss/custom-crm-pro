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
